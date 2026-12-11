// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests of the daemon's tab manager against the in-memory browser; its tabs close with their workspace, against the real workspace registry.
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import pino from "pino";
import {
  BROWSER_TABS_FILE_NAME,
  DaemonBrowserManager,
  MAX_BROWSER_TABS,
  type DaemonBrowserScreencastFrame,
} from "./daemon-browser-manager.js";
import { FakeBrowserRuntime, flushTimers } from "./test-utils/fake-browser-runtime.js";
import {
  createPersistedWorkspaceRecord,
  FileBackedWorkspaceRegistry,
} from "../server/workspace-registry.js";

const WORKSPACE_A = "workspace-a";
const WORKSPACE_B = "workspace-b";
const homes: string[] = [];

function createLogger(): pino.Logger {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  } as unknown as pino.Logger;
}

async function createHome(): Promise<string> {
  const home = await mkdtemp(path.join(os.tmpdir(), "paseo-daemon-browser-"));
  homes.push(home);
  return home;
}

function createManager(options: {
  paseoHome: string;
  runtime?: FakeBrowserRuntime;
  now?: () => number;
}) {
  const runtime = options.runtime ?? new FakeBrowserRuntime();
  const manager = new DaemonBrowserManager({
    paseoHome: options.paseoHome,
    logger: createLogger(),
    runtime,
    ...(options.now ? { now: options.now } : {}),
  });
  return { manager, runtime };
}

function viewer(overrides: Partial<{ maxWidth: number; maxHeight: number; quality: number }> = {}) {
  const frames: DaemonBrowserScreencastFrame[] = [];
  const ended: string[] = [];
  return {
    frames,
    ended,
    viewer: {
      maxWidth: 800,
      maxHeight: 600,
      quality: 60,
      ...overrides,
      onFrame: (frame: DaemonBrowserScreencastFrame) => frames.push(frame),
      onEnded: (reason: string) => ended.push(reason),
    },
  };
}

async function createRegistry(
  paseoHome: string,
  workspaces: { workspaceId: string; archived?: boolean }[],
): Promise<FileBackedWorkspaceRegistry> {
  const registry = new FileBackedWorkspaceRegistry(
    path.join(paseoHome, "projects", "workspaces.json"),
    pino({ level: "silent" }),
  );
  await registry.initialize();
  for (const workspace of workspaces) {
    await registry.upsert(
      createPersistedWorkspaceRecord({
        workspaceId: workspace.workspaceId,
        projectId: "project-1",
        cwd: `/repo/${workspace.workspaceId}`,
        kind: "worktree",
        displayName: workspace.workspaceId,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
        archivedAt: workspace.archived ? "2026-12-02T00:00:00.000Z" : null,
      }),
    );
  }
  return registry;
}

async function persistedWorkspaceIds(paseoHome: string): Promise<string[]> {
  const persisted = JSON.parse(
    await readFile(path.join(paseoHome, BROWSER_TABS_FILE_NAME), "utf8"),
  ) as { tabs: { workspaceId: string }[] };
  return persisted.tabs.map((tab) => tab.workspaceId);
}

afterEach(async () => {
  await Promise.all(homes.splice(0).map((home) => rm(home, { recursive: true, force: true })));
});

describe("tab registry and persistence", () => {
  test("a created tab is listed, persisted, and read back by a fresh manager without a launch", async () => {
    const paseoHome = await createHome();
    const { manager, runtime } = createManager({ paseoHome });

    const tab = await manager.createTab({
      workspaceId: WORKSPACE_A,
      cwd: "/repo",
      url: "example.com",
    });
    await manager.flushPersistence();

    expect(tab).toMatchObject({
      workspaceId: WORKSPACE_A,
      cwd: "/repo",
      url: "https://example.com",
      viewport: { mode: "responsive" },
      lastError: null,
    });
    expect(manager.listTabs(WORKSPACE_A).map((entry) => entry.id)).toEqual([tab.id]);
    expect(manager.listTabs(WORKSPACE_B)).toEqual([]);
    expect(runtime.launches).toHaveLength(1);
    expect(runtime.currentPages[0]?.navigations).toEqual(["https://example.com"]);

    const persisted = JSON.parse(
      await readFile(path.join(paseoHome, BROWSER_TABS_FILE_NAME), "utf8"),
    );
    expect(persisted).toEqual({
      version: 1,
      tabs: [
        {
          browserId: tab.id,
          workspaceId: WORKSPACE_A,
          cwd: "/repo",
          url: "https://example.com",
          viewport: { mode: "responsive" },
          createdAt: tab.createdAt,
        },
      ],
    });

    const second = createManager({ paseoHome });
    expect(second.manager.listTabs(WORKSPACE_A)).toEqual([
      expect.objectContaining({
        id: tab.id,
        url: "https://example.com",
        title: "",
        pageSize: null,
      }),
    ]);
    expect(second.runtime.launches).toHaveLength(0);
    await manager.close();
    await second.manager.close();
  });

  test("closing a tab removes it from the file, closes its page and tells its viewers", async () => {
    const paseoHome = await createHome();
    const { manager, runtime } = createManager({ paseoHome });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    const watcher = viewer();
    await manager.addScreencastViewer(tab.id, watcher.viewer);

    await manager.closeTab(tab.id);
    await manager.flushPersistence();

    expect(manager.listTabs(WORKSPACE_A)).toEqual([]);
    expect(runtime.currentPages[0]?.closed).toBe(true);
    expect(watcher.ended).toEqual(["closed"]);
    expect(
      JSON.parse(await readFile(path.join(paseoHome, BROWSER_TABS_FILE_NAME), "utf8")),
    ).toEqual({
      version: 1,
      tabs: [],
    });
    await expect(manager.closeTab(tab.id)).rejects.toThrow(`Browser tab ${tab.id} not found`);
    await manager.close();
  });

  test("a corrupt or missing tabs file starts the manager empty", async () => {
    const paseoHome = await createHome();
    await writeFile(path.join(paseoHome, BROWSER_TABS_FILE_NAME), "{not json");
    const { manager } = createManager({ paseoHome });
    expect(manager.listTabs(WORKSPACE_A)).toEqual([]);
    await manager.close();

    const empty = createManager({ paseoHome: await createHome() });
    expect(empty.manager.listTabs(WORKSPACE_A)).toEqual([]);
    await empty.manager.close();
  });

  test("the most recently used tab is the workspace's active one", async () => {
    let clock = 1_000;
    const { manager } = createManager({ paseoHome: await createHome(), now: () => clock });
    const first = await manager.createTab({ workspaceId: WORKSPACE_A });
    clock += 1;
    const second = await manager.createTab({ workspaceId: WORKSPACE_A });
    expect(manager.getWorkspaceActiveBrowserId(WORKSPACE_A)).toBe(second.id);
    clock += 1;
    await manager.navigate(first.id, "reload");
    expect(manager.getWorkspaceActiveBrowserId(WORKSPACE_A)).toBe(first.id);
    expect(manager.getBrowserWorkspaceId(first.id)).toBe(WORKSPACE_A);
    expect(manager.getWorkspaceActiveBrowserId(WORKSPACE_B)).toBeNull();
    await manager.close();
  });
});

describe("addresses", () => {
  test("a bare host becomes https, localhost http, and a foreign scheme is refused", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    expect((await manager.createTab({ workspaceId: WORKSPACE_A, url: "localhost:3000" })).url).toBe(
      "http://localhost:3000",
    );
    expect((await manager.createTab({ workspaceId: WORKSPACE_A, url: "" })).url).toBe(
      "https://example.com",
    );
    await expect(
      manager.createTab({ workspaceId: WORKSPACE_A, url: "file:///etc/hosts" }),
    ).rejects.toThrow("Blocked unsupported browser URL: file:");
    expect(manager.listTabs(WORKSPACE_A)).toHaveLength(2);
    expect(runtime.currentPages.map((page) => page.navigations)).toEqual([
      ["http://localhost:3000"],
      ["https://example.com"],
    ]);
    await manager.close();
  });

  test("about:blank opens no navigation", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    await manager.createTab({ workspaceId: WORKSPACE_A, url: "about:blank" });
    expect(runtime.currentPages[0]?.navigations).toEqual([]);
    await manager.close();
  });
});

describe("pages open on first use", () => {
  test("a listing never launches; preparing a stored tab opens it at its address", async () => {
    const paseoHome = await createHome();
    const first = createManager({ paseoHome });
    const tab = await first.manager.createTab({ workspaceId: WORKSPACE_A, url: "https://a.test/" });
    await first.manager.flushPersistence();
    await first.manager.close();

    const { manager, runtime } = createManager({ paseoHome });
    manager.listTabs(WORKSPACE_A);
    expect(runtime.launches).toHaveLength(0);
    expect(manager.getTabContents(tab.id)).toBeNull();

    expect(await manager.prepareTab(tab.id)).toBe(true);
    expect(runtime.launches).toHaveLength(1);
    expect(runtime.currentPages[0]?.navigations).toEqual(["https://a.test/"]);
    expect(manager.getTabContents(tab.id)).not.toBeNull();
    expect(await manager.prepareTab("missing")).toBe(false);
    await manager.close();
  });

  test("a failed navigation lands in lastError and the tab stays", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A, url: "https://ok.test/" });
    const page = runtime.currentPages[0]!;
    page.failNavigationTo = "https://down.test";

    await manager.navigate(tab.id, "url", "down.test");
    await flushTimers();

    expect(manager.getTab(tab.id)).toMatchObject({
      isLoading: false,
      lastError: "net::ERR_NAME_NOT_RESOLVED at https://down.test",
    });
    await manager.close();
  });

  test("load events refresh the title, the favicon, the history and the address", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A, url: "https://a.test/" });
    const page = runtime.currentPages[0]!;
    page.currentTitle = "A test";
    page.cdp.historyIndex = 1;
    page.cdp.historyLength = 3;

    await manager.navigate(tab.id, "url", "https://a.test/next");
    await flushTimers();

    expect(manager.getTab(tab.id)).toMatchObject({
      url: "https://a.test/next",
      title: "A test",
      faviconUrl: "https://a.test/favicon.ico",
      canGoBack: true,
      canGoForward: true,
      isLoading: false,
    });
    await manager.close();
  });

  test("the browser's exit keeps the tabs, ends their streams and relaunches on the next use", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A, url: "https://a.test/" });
    const watcher = viewer();
    await manager.addScreencastViewer(tab.id, watcher.viewer);

    runtime.launches[0]!.disconnect();

    expect(watcher.ended).toEqual(["browser exited"]);
    expect(manager.getTab(tab.id)).toMatchObject({
      lastError: "The browser exited; the tab opens again on its next use.",
    });
    expect(manager.getTabContents(tab.id)).toBeNull();

    expect(await manager.prepareTab(tab.id)).toBe(true);
    expect(runtime.launches).toHaveLength(2);
    expect(runtime.currentPages[0]?.navigations).toEqual(["https://a.test/"]);
    expect(manager.getTab(tab.id)?.lastError).toBeNull();
    await manager.close();
  });

  test("a launch failure answers the caller and the next attempt launches again", async () => {
    const runtime = new FakeBrowserRuntime();
    runtime.launchError = new Error("no chrome");
    const { manager } = createManager({ paseoHome: await createHome(), runtime });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    expect(tab.lastError).toBe("no chrome");
    runtime.launchError = null;
    expect(await manager.prepareTab(tab.id)).toBe(true);
    expect(runtime.launches).toHaveLength(1);
    await manager.close();
  });
});

describe("viewport and viewer size", () => {
  test("in responsive mode the latest viewer's pane sizes the page, the scale capped at 2", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    const cdp = runtime.currentPages[0]!.cdp;
    expect(cdp.commandsNamed("Emulation.setDeviceMetricsOverride").at(-1)?.params).toEqual({
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });

    await manager.setViewerSize(tab.id, { width: 1024, height: 700, deviceScaleFactor: 3 });
    await manager.setViewerSize(tab.id, { width: 390, height: 844, deviceScaleFactor: 2 });

    const applied = cdp.commandsNamed("Emulation.setDeviceMetricsOverride").map((c) => c.params);
    expect(applied.slice(-2)).toEqual([
      { width: 1024, height: 700, deviceScaleFactor: 2, mobile: false },
      { width: 390, height: 844, deviceScaleFactor: 2, mobile: false },
    ]);
    expect(manager.getTab(tab.id)?.pageSize).toEqual({ width: 390, height: 844 });
    await manager.close();
  });

  test("a fixed viewport ignores viewers and is persisted", async () => {
    const paseoHome = await createHome();
    const { manager, runtime } = createManager({ paseoHome });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    const cdp = runtime.currentPages[0]!.cdp;

    await manager.setViewport(tab.id, { mode: "fixed", width: 1440, height: 900 });
    await manager.setViewerSize(tab.id, { width: 300, height: 200 });
    await manager.flushPersistence();

    const applied = cdp.commandsNamed("Emulation.setDeviceMetricsOverride").map((c) => c.params);
    expect(applied.slice(-2)).toEqual([
      { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
      { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
    ]);
    expect(manager.getTab(tab.id)).toMatchObject({
      viewport: { mode: "fixed", width: 1440, height: 900 },
      pageSize: { width: 1440, height: 900 },
    });
    const persisted = JSON.parse(
      await readFile(path.join(paseoHome, BROWSER_TABS_FILE_NAME), "utf8"),
    );
    expect(persisted.tabs[0].viewport).toEqual({ mode: "fixed", width: 1440, height: 900 });
    await manager.close();
  });
});

describe("input", () => {
  test("viewer events reach the page as CDP input commands", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    const cdp = runtime.currentPages[0]!.cdp;

    await manager.dispatchInput(tab.id, { type: "mouse", action: "move", x: 10, y: 12 });
    await manager.dispatchInput(tab.id, {
      type: "mouse",
      action: "down",
      x: 10,
      y: 12,
      button: "left",
    });
    await manager.dispatchInput(tab.id, { type: "wheel", x: 10, y: 12, deltaX: 0, deltaY: 50 });
    await manager.dispatchInput(tab.id, { type: "key", action: "down", key: "Enter" });
    await manager.dispatchInput(tab.id, { type: "insert_text", text: "héllo" });
    await manager.dispatchInput(tab.id, { type: "viewer_size", width: 640, height: 480 });

    expect(cdp.commandsNamed("Input.dispatchMouseEvent").map((c) => c.params?.type)).toEqual([
      "mouseMoved",
      "mousePressed",
      "mouseWheel",
    ]);
    expect(cdp.commandsNamed("Input.dispatchKeyEvent")[0]?.params).toMatchObject({
      type: "keyDown",
      key: "Enter",
      text: "\r",
    });
    expect(cdp.commandsNamed("Input.insertText")[0]?.params).toEqual({ text: "héllo" });
    expect(cdp.commandsNamed("Emulation.setDeviceMetricsOverride").at(-1)?.params).toMatchObject({
      width: 640,
      height: 480,
    });
    await expect(
      manager.dispatchInput("missing", { type: "mouse", action: "move", x: 0, y: 0 }),
    ).rejects.toThrow("Browser tab missing not found");
    await manager.close();
  });
});

describe("screencast", () => {
  test("one screencast per page serves every viewer, grows with the largest and stops with the last", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    const page = runtime.currentPages[0]!;
    const small = viewer({ maxWidth: 800, maxHeight: 600, quality: 60 });
    const large = viewer({ maxWidth: 1600, maxHeight: 1200, quality: 60 });

    const smallHandle = await manager.addScreencastViewer(tab.id, small.viewer);
    expect(page.cdp.commandsNamed("Page.startScreencast").map((c) => c.params)).toEqual([
      { format: "jpeg", quality: 60, maxWidth: 800, maxHeight: 600, everyNthFrame: 1 },
    ]);
    expect(page.actions).toContain("bringToFront");

    page.emitScreencastFrame({ width: 800, height: 600, sessionId: 3 });
    expect(page.cdp.commandsNamed("Page.screencastFrameAck").map((c) => c.params)).toEqual([
      { sessionId: 3 },
    ]);
    expect(small.frames).toHaveLength(1);
    expect(small.frames[0]).toMatchObject({
      width: 800,
      height: 600,
      deviceWidth: 800,
      deviceHeight: 600,
      deviceScaleFactor: 1,
      pageScaleFactor: 1,
    });
    expect(small.frames[0]?.image.subarray(0, 3)).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));

    const largeHandle = await manager.addScreencastViewer(tab.id, large.viewer);
    expect(page.cdp.commandsNamed("Page.stopScreencast")).toHaveLength(1);
    expect(page.cdp.commandsNamed("Page.startScreencast").at(-1)?.params).toEqual({
      format: "jpeg",
      quality: 60,
      maxWidth: 1600,
      maxHeight: 1200,
      everyNthFrame: 1,
    });
    page.emitScreencastFrame({ width: 1600, height: 1200 });
    expect(small.frames).toHaveLength(2);
    expect(large.frames).toHaveLength(1);
    expect(page.cdp.listenerCount("Page.screencastFrame")).toBe(1);

    await largeHandle.remove();
    expect(page.cdp.commandsNamed("Page.stopScreencast")).toHaveLength(1);
    await smallHandle.update({ maxWidth: 400, maxHeight: 300, quality: 60 });
    expect(page.cdp.commandsNamed("Page.startScreencast")).toHaveLength(2);
    await smallHandle.remove();
    expect(page.cdp.commandsNamed("Page.stopScreencast")).toHaveLength(2);
    page.emitScreencastFrame({ width: 800, height: 600 });
    expect(small.frames).toHaveLength(2);
    await manager.close();
  });

  test("a frame's device size follows the applied metrics and scale", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    await manager.setViewerSize(tab.id, { width: 500, height: 400, deviceScaleFactor: 2 });
    const watcher = viewer({ maxWidth: 1000, maxHeight: 800 });
    await manager.addScreencastViewer(tab.id, watcher.viewer);

    runtime.currentPages[0]!.emitScreencastFrame({
      width: 1000,
      height: 800,
      deviceWidth: 500,
      deviceHeight: 400,
    });

    expect(watcher.frames[0]).toMatchObject({
      width: 1000,
      height: 800,
      deviceWidth: 500,
      deviceHeight: 400,
      deviceScaleFactor: 2,
    });
    await manager.close();
  });
});

describe("tab change notifications", () => {
  test("several changes within the window reach a listener once, per workspace", async () => {
    const { manager } = createManager({ paseoHome: await createHome() });
    const changesA: number[] = [];
    const changesB: number[] = [];
    const stop = manager.onTabsChanged(WORKSPACE_A, () =>
      changesA.push(manager.listTabs(WORKSPACE_A).length),
    );
    manager.onTabsChanged(WORKSPACE_B, () => changesB.push(1));

    await manager.createTab({ workspaceId: WORKSPACE_A });
    await manager.createTab({ workspaceId: WORKSPACE_A });
    await flushTimers();

    expect(changesA).toEqual([2]);
    expect(changesB).toEqual([]);
    stop();
    await manager.createTab({ workspaceId: WORKSPACE_A });
    await flushTimers();
    expect(changesA).toEqual([2]);
    await manager.close();
  });
});

describe("the engine's view of a tab", () => {
  test("console messages are kept, dialogs are collected and settled by policy", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A, url: "https://a.test/" });
    const page = runtime.currentPages[0]!;
    const contents = manager.getTabContents(tab.id)!;

    for (let index = 0; index < 205; index += 1)
      page.logConsole("log", `line ${index}`, "https://a.test/app.js", index);
    const messages = contents.getConsoleMessages?.() ?? [];
    expect(messages).toHaveLength(200);
    expect(messages[0]).toMatchObject({
      level: "log",
      message: "line 5",
      source: "https://a.test/app.js",
      line: 5,
    });

    const captured = await contents.captureDialogs!(async () => {
      const alert = page.openDialog("alert", "Saved");
      const confirm = page.openDialog("confirm", "Sure?");
      await Promise.resolve();
      return { alert: alert.accepted, confirm: confirm.accepted };
    });
    expect(captured.result).toEqual({ alert: true, confirm: false });
    expect(captured.dialogs.map((dialog) => [dialog.type, dialog.action])).toEqual([
      ["alert", "accepted"],
      ["confirm", "dismissed"],
    ]);

    expect(contents.getURL()).toBe("https://a.test/");
    expect(contents.isDestroyed()).toBe(false);
    await contents.loadURL("https://a.test/two");
    expect(page.navigations.at(-1)).toBe("https://a.test/two");
    await expect(contents.loadURL("javascript:alert(1)")).rejects.toThrow(
      "Blocked unsupported browser URL: javascript:",
    );
    const image = await contents.captureFrame(new AbortController().signal);
    expect(image.toPNG().subarray(0, 4)).toEqual(new Uint8Array([137, 80, 78, 71]));
    expect(image.getSize()).toEqual({ width: 1280, height: 800 });
    await manager.closeTab(tab.id);
    expect(contents.isDestroyed()).toBe(true);
    await manager.close();
  });
});

describe("pointer move coalescing", () => {
  test("a burst of moves costs a couple of round trips and ends on the last position", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    const cdp = runtime.currentPages[0]!.cdp;
    cdp.delayMs = 20;

    const moves: Promise<void>[] = [];
    for (let index = 0; index < 50; index += 1) {
      moves.push(
        manager.dispatchInput(tab.id, { type: "mouse", action: "move", x: index, y: index * 2 }),
      );
    }
    await Promise.all(moves);

    const sent = cdp.commandsNamed("Input.dispatchMouseEvent");
    expect(sent.length).toBeLessThanOrEqual(3);
    expect(sent.at(-1)?.params).toMatchObject({ type: "mouseMoved", x: 49, y: 98 });
    await manager.close();
  });

  test("a button press waits for the moves before it and goes to their last position", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    const cdp = runtime.currentPages[0]!.cdp;
    cdp.delayMs = 10;

    void manager.dispatchInput(tab.id, { type: "mouse", action: "move", x: 1, y: 1 });
    void manager.dispatchInput(tab.id, { type: "mouse", action: "move", x: 2, y: 2 });
    void manager.dispatchInput(tab.id, { type: "mouse", action: "move", x: 3, y: 3 });
    await manager.dispatchInput(tab.id, {
      type: "mouse",
      action: "down",
      x: 3,
      y: 3,
      button: "left",
    });

    expect(
      cdp.commandsNamed("Input.dispatchMouseEvent").map((c) => [c.params?.type, c.params?.x]),
    ).toEqual([
      ["mouseMoved", 1],
      ["mouseMoved", 3],
      ["mousePressed", 3],
    ]);
    await manager.close();
  });
});

describe("review fixes", () => {
  test("M1: frames reach a viewer once after several start and stop cycles", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    const page = runtime.currentPages[0]!;
    for (let cycle = 0; cycle < 2; cycle += 1) {
      const handle = await manager.addScreencastViewer(tab.id, viewer().viewer);
      await handle.remove();
    }
    const watcher = viewer();
    await manager.addScreencastViewer(tab.id, watcher.viewer);

    page.emitScreencastFrame({ width: 800, height: 600 });

    expect(watcher.frames).toHaveLength(1);
    expect(page.cdp.listenerCount("Page.screencastFrame")).toBe(1);
    await manager.close();
  });

  test("M2: a screencast that fails to start leaves no viewer behind and no running state", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    const page = runtime.currentPages[0]!;
    page.cdp.failing.set("Page.startScreencast", new Error("Target closed"));
    const watcher = viewer();

    await expect(manager.addScreencastViewer(tab.id, watcher.viewer)).rejects.toThrow(
      "Target closed",
    );

    page.emitScreencastFrame({ width: 800, height: 600 });
    expect(watcher.frames).toEqual([]);
    expect(manager.getLastScreencastFrame(tab.id)).toBeNull();
    page.cdp.failing.delete("Page.startScreencast");
    await manager.addScreencastViewer(tab.id, watcher.viewer);
    expect(page.cdp.commandsNamed("Page.startScreencast")).toHaveLength(2);
    page.emitScreencastFrame({ width: 800, height: 600 });
    expect(watcher.frames).toHaveLength(1);
    await manager.close();
  });

  test("M3: the newest frame is kept for a viewer joining later and dropped with the page", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    const page = runtime.currentPages[0]!;
    expect(manager.getLastScreencastFrame(tab.id)).toBeNull();
    await manager.addScreencastViewer(tab.id, viewer().viewer);
    page.emitScreencastFrame({ width: 800, height: 600 });
    page.emitScreencastFrame({ width: 801, height: 600 });

    expect(manager.getLastScreencastFrame(tab.id)).toMatchObject({ width: 801 });

    runtime.launches[0]!.disconnect();
    expect(manager.getLastScreencastFrame(tab.id)).toBeNull();
    await manager.close();
  });

  test("M4: a tab closed while its page opens leaves no page behind", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    await manager.createTab({ workspaceId: WORKSPACE_A });
    const instance = runtime.launches[0]!;
    let releasePage!: () => void;
    instance.beforeNewPage = () =>
      new Promise<void>((resolve) => {
        releasePage = resolve;
      });

    const creating = manager.createTab({ workspaceId: WORKSPACE_A });
    await flushTimers(10);
    const opening = manager.listTabs(WORKSPACE_A)[1]!;
    await manager.closeTab(opening.id);
    releasePage();
    await creating;

    expect(instance.pages).toHaveLength(2);
    expect(instance.pages[1]!.closed).toBe(true);
    expect(manager.listTabs(WORKSPACE_A)).toHaveLength(1);
    expect(manager.getTabContents(opening.id)).toBeNull();
    await manager.close();
  });

  test("L1: an error page never becomes the tab's address, a stored foreign address becomes about:blank", async () => {
    const paseoHome = await createHome();
    const { manager, runtime } = createManager({ paseoHome });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A, url: "https://a.test/" });
    const page = runtime.currentPages[0]!;

    page.emit("navigated", "chrome-error://chromewebdata/");
    await flushTimers();
    expect(manager.getTab(tab.id)?.url).toBe("https://a.test/");
    await manager.close();

    await writeFile(
      path.join(paseoHome, BROWSER_TABS_FILE_NAME),
      JSON.stringify({
        version: 1,
        tabs: [
          {
            browserId: "stored",
            workspaceId: WORKSPACE_A,
            url: "file:///etc/hosts",
            viewport: { mode: "responsive" },
            createdAt: 1,
          },
        ],
      }),
    );
    const reloaded = createManager({ paseoHome });
    expect(reloaded.manager.listTabs(WORKSPACE_A)).toEqual([
      expect.objectContaining({ id: "stored", url: "about:blank" }),
    ]);
    await reloaded.manager.prepareTab("stored");
    expect(reloaded.runtime.currentPages[0]!.navigations).toEqual([]);
    await reloaded.manager.close();
  });

  test("L2: page metrics never exceed 10000 on a side", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    await manager.setViewport(tab.id, { mode: "fixed", width: 20_000, height: 5 });
    const cdp = runtime.currentPages[0]!.cdp;
    expect(cdp.commandsNamed("Emulation.setDeviceMetricsOverride").at(-1)?.params).toMatchObject({
      width: 10_000,
      height: 5,
    });
    expect(manager.getTab(tab.id)?.pageSize).toEqual({ width: 10_000, height: 5 });
    await manager.close();
  });

  test("L3: at most 24 tabs on one Mac, and a popup is closed at once", async () => {
    const { manager, runtime } = createManager({ paseoHome: await createHome() });
    for (let index = 0; index < MAX_BROWSER_TABS; index += 1) {
      await manager.createTab({ workspaceId: WORKSPACE_A, url: "about:blank" });
    }
    await expect(manager.createTab({ workspaceId: WORKSPACE_B })).rejects.toThrow(
      "Too many browser tabs open on this Mac (24); close one first",
    );
    expect(manager.listTabs(WORKSPACE_A)).toHaveLength(24);

    const popup = runtime.currentPages[0]!.openPopup();
    const second = runtime.currentPages[0]!.openPopup();
    await flushTimers(5);
    expect(popup.closed).toBe(true);
    expect(second.closed).toBe(true);
    expect(runtime.currentPages).toHaveLength(24);
    await manager.close();
  });
});

describe("tabs close with their workspace", () => {
  test("AC1: archiving a workspace closes its tabs, pages and streams; other workspaces keep theirs", async () => {
    const paseoHome = await createHome();
    const registry = await createRegistry(paseoHome, [
      { workspaceId: WORKSPACE_A },
      { workspaceId: WORKSPACE_B },
    ]);
    const { manager, runtime } = createManager({ paseoHome });
    const stop = await manager.followWorkspaces(registry);
    const first = await manager.createTab({ workspaceId: WORKSPACE_A });
    await manager.createTab({ workspaceId: WORKSPACE_A, url: "about:blank" });
    const kept = await manager.createTab({ workspaceId: WORKSPACE_B });
    const watcher = viewer();
    await manager.addScreencastViewer(first.id, watcher.viewer);

    await registry.archive(WORKSPACE_A, "2026-12-11T10:00:00.000Z");
    await manager.flushPersistence();
    await flushTimers(5);

    expect(manager.listTabs(WORKSPACE_A)).toEqual([]);
    expect(manager.listTabs(WORKSPACE_B).map((tab) => tab.id)).toEqual([kept.id]);
    expect(runtime.currentPages.map((page) => page.closed)).toEqual([true, true, false]);
    expect(watcher.ended).toEqual(["closed"]);
    expect(await persistedWorkspaceIds(paseoHome)).toEqual([WORKSPACE_B]);
    stop();
    await manager.close();
  });

  test("AC2: removing a workspace closes its tabs, and its freed places take new tabs", async () => {
    const paseoHome = await createHome();
    const registry = await createRegistry(paseoHome, [
      { workspaceId: WORKSPACE_A },
      { workspaceId: WORKSPACE_B },
    ]);
    const { manager } = createManager({ paseoHome });
    const stop = await manager.followWorkspaces(registry);
    for (let index = 0; index < MAX_BROWSER_TABS; index += 1) {
      await manager.createTab({ workspaceId: WORKSPACE_A, url: "about:blank" });
    }

    await registry.remove(WORKSPACE_A);
    await manager.flushPersistence();

    expect(manager.listTabs(WORKSPACE_A)).toEqual([]);
    expect(await persistedWorkspaceIds(paseoHome)).toEqual([]);
    const tab = await manager.createTab({ workspaceId: WORKSPACE_B, url: "about:blank" });
    expect(manager.listTabs(WORKSPACE_B).map((entry) => entry.id)).toEqual([tab.id]);
    stop();
    await manager.close();
  });

  test("AC3: on start, stored tabs of archived or unknown workspaces close and active ones stay", async () => {
    const paseoHome = await createHome();
    const before = createManager({ paseoHome });
    const active = await before.manager.createTab({ workspaceId: WORKSPACE_A, url: "about:blank" });
    await before.manager.createTab({ workspaceId: WORKSPACE_B, url: "about:blank" });
    await before.manager.createTab({ workspaceId: "workspace-gone", url: "about:blank" });
    await before.manager.close();
    const registry = await createRegistry(paseoHome, [
      { workspaceId: WORKSPACE_A },
      { workspaceId: WORKSPACE_B, archived: true },
    ]);

    const { manager, runtime } = createManager({ paseoHome });
    const stop = await manager.followWorkspaces(registry);
    await manager.flushPersistence();

    expect(manager.listTabs(WORKSPACE_A).map((tab) => tab.id)).toEqual([active.id]);
    expect(manager.listTabs(WORKSPACE_B)).toEqual([]);
    expect(manager.listTabs("workspace-gone")).toEqual([]);
    expect(await persistedWorkspaceIds(paseoHome)).toEqual([WORKSPACE_A]);
    expect(runtime.launches).toHaveLength(0);
    stop();
    await manager.close();
  });

  test("AC3: an empty registry, as one that failed to load reads, closes no stored tab", async () => {
    const paseoHome = await createHome();
    const before = createManager({ paseoHome });
    await before.manager.createTab({ workspaceId: WORKSPACE_A, url: "about:blank" });
    await before.manager.close();
    await mkdir(path.join(paseoHome, "projects"), { recursive: true });
    await writeFile(path.join(paseoHome, "projects", "workspaces.json"), "{not json");
    const registry = await createRegistry(paseoHome, []);

    const { manager } = createManager({ paseoHome });
    const stop = await manager.followWorkspaces(registry);
    await manager.flushPersistence();

    expect(manager.listTabs(WORKSPACE_A)).toHaveLength(1);
    expect(await persistedWorkspaceIds(paseoHome)).toEqual([WORKSPACE_A]);
    stop();
    await manager.close();
  });

  test("after it stops following, an archived workspace keeps its tabs", async () => {
    const paseoHome = await createHome();
    const registry = await createRegistry(paseoHome, [{ workspaceId: WORKSPACE_A }]);
    const { manager } = createManager({ paseoHome });
    const stop = await manager.followWorkspaces(registry);
    await manager.createTab({ workspaceId: WORKSPACE_A, url: "about:blank" });

    stop();
    await registry.archive(WORKSPACE_A, "2026-12-11T10:00:00.000Z");

    expect(manager.listTabs(WORKSPACE_A)).toHaveLength(1);
    await manager.close();
  });
});
