// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests of the runtime whose pages a window hosts, alone and under the tab manager, against a scripted window.
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import type pino from "pino";
import type {
  BrowserPageCommandRequest,
  BrowserPageEvent,
  BrowserTabViewport,
} from "@getpaseo/protocol/messages";
import { DaemonBrowserManager } from "./daemon-browser-manager.js";
import { flushTimers } from "./test-utils/fake-browser-runtime.js";
import {
  BROWSER_PAGE_HOST_MISSING_MESSAGE,
  WindowBrowserRuntime,
  type BrowserPageHostLink,
} from "./window-browser-runtime.js";

const homes: string[] = [];

function createLogger(): pino.Logger {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } as unknown as pino.Logger;
}

/**
 * A window as the daemon sees it: it takes the daemon's commands and answers them as a real
 * window would (the script), and it reports page events when told to.
 */
class FakeWindow {
  public readonly requests: BrowserPageCommandRequest[] = [];
  public readonly link: BrowserPageHostLink;
  /** Answers queued by command kind; a missing answer leaves the command pending. */
  public auto = true;
  public failWith = new Map<string, string>();
  public results = new Map<string, unknown>();
  public viewports: BrowserTabViewport[] = [];

  public constructor(
    public readonly runtime: WindowBrowserRuntime,
    public readonly clientId: string,
    hostKind = "desktop app",
  ) {
    this.link = {
      clientId,
      hostKind,
      userAgent: null,
      send: (message) => {
        this.requests.push(message);
        if (this.auto) queueMicrotask(() => this.answer(message));
      },
    };
  }

  public answer(message: BrowserPageCommandRequest): void {
    const failure = this.failWith.get(message.command.kind);
    if (failure) {
      this.runtime.receiveResponse(
        {
          type: "browser.page.command.response",
          payload: { requestId: message.requestId, pageId: message.pageId, error: failure },
        },
        this.clientId,
      );
      return;
    }
    if (message.command.kind === "set_viewport") {
      this.viewports.push(message.command.viewport);
      const size =
        message.command.viewport.mode === "fixed"
          ? message.command.viewport
          : { width: 1000, height: 700 };
      this.emit(message.pageId, { kind: "resized", ...size, deviceScaleFactor: 1 });
    }
    if (message.command.kind === "goto") {
      this.emit(message.pageId, { kind: "navigated", url: message.command.url });
      this.emit(message.pageId, { kind: "domcontentloaded" });
      this.emit(message.pageId, { kind: "load" });
    }
    const result =
      this.results.get(message.command.kind) ??
      (message.command.kind === "title" ? "A page" : undefined);
    this.runtime.receiveResponse(
      {
        type: "browser.page.command.response",
        payload: {
          requestId: message.requestId,
          pageId: message.pageId,
          ...(result !== undefined ? { result } : {}),
        },
      },
      this.clientId,
    );
  }

  public emit(pageId: string, event: BrowserPageEvent): void {
    this.runtime.receiveEvent(pageId, event, this.clientId);
  }

  public commands(kind?: string): BrowserPageCommandRequest[] {
    return kind ? this.requests.filter((request) => request.command.kind === kind) : this.requests;
  }
}

function createRuntime(options: { commandTimeoutMs?: number } = {}) {
  const runtime = new WindowBrowserRuntime({ logger: createLogger(), ...options });
  return runtime;
}

async function createManager(runtime: WindowBrowserRuntime) {
  const paseoHome = await mkdtemp(path.join(os.tmpdir(), "paseo-window-browser-"));
  homes.push(paseoHome);
  return new DaemonBrowserManager({ paseoHome, logger: createLogger(), runtime });
}

afterEach(async () => {
  await Promise.all(homes.splice(0).map((home) => rm(home, { recursive: true, force: true })));
});

describe("WindowBrowserRuntime", () => {
  test("without a window the capability says to open the work window, and a launch fails the same way", async () => {
    const runtime = createRuntime();
    expect(runtime.capabilityState()).toEqual({
      enabled: false,
      reason: BROWSER_PAGE_HOST_MISSING_MESSAGE,
    });
    await expect(runtime.launch()).rejects.toThrow(BROWSER_PAGE_HOST_MISSING_MESSAGE);
  });

  test("a registered window enables the capability and hears about its own change", () => {
    const runtime = createRuntime();
    const changes = vi.fn();
    runtime.onChange(changes);
    const window = new FakeWindow(runtime, "client-a");
    const unregister = runtime.registerHost(window.link);
    expect(runtime.capabilityState()).toEqual({ enabled: true, reason: "" });
    expect(changes).toHaveBeenCalledTimes(1);
    unregister();
    expect(runtime.capabilityState().enabled).toBe(false);
    expect(changes).toHaveBeenCalledTimes(2);
  });

  test("the installed app's window hosts pages before a development one, whichever came last", async () => {
    const runtime = createRuntime();
    const installed = new FakeWindow(runtime, "installed", "desktop app");
    const development = new FakeWindow(runtime, "dev", "desktop app (development)");
    runtime.registerHost(installed.link);
    runtime.registerHost(development.link);
    expect(runtime.currentHost()?.clientId).toBe("installed");
    const launch = await runtime.launch();
    await launch.instance.newPage({
      browserId: "tab-1",
      workspaceId: "ws",
      viewport: { mode: "responsive" },
    });
    expect(installed.commands("open")).toHaveLength(1);
    expect(development.commands()).toHaveLength(0);
  });

  test("a page's commands go to the window and its answers come back; events reach the listeners", async () => {
    const runtime = createRuntime();
    const window = new FakeWindow(runtime, "client-a");
    runtime.registerHost(window.link);
    const launch = await runtime.launch();
    expect(launch.headless).toBe(false);
    const page = await launch.instance.newPage({
      browserId: "tab-1",
      workspaceId: "ws",
      viewport: { mode: "responsive" },
    });
    expect(page.hostClientId).toBe("client-a");
    const open = window.commands("open")[0]!.command;
    expect(open).toEqual({
      kind: "open",
      browserId: "tab-1",
      workspaceId: "ws",
      viewport: { mode: "responsive" },
    });

    const navigated: string[] = [];
    const loads = vi.fn();
    page.on("navigated", (url) => navigated.push(url));
    page.on("load", loads);
    await page.goto("https://a.test/");
    expect(navigated).toEqual(["https://a.test/"]);
    expect(loads).toHaveBeenCalledTimes(1);
    expect(page.url()).toBe("https://a.test/");
    expect(await page.title()).toBe("A page");

    window.results.set("evaluate", 42);
    expect(await page.evaluate("6 * 7")).toBe(42);

    const cdp = await page.createCdpSession();
    window.results.set("cdp", { frameId: "f" });
    expect(await cdp.send("Page.enable")).toEqual({ frameId: "f" });
    expect(window.commands("cdp").at(-1)!.command).toEqual({ kind: "cdp", method: "Page.enable" });
    const frames: Record<string, unknown>[] = [];
    cdp.on("Page.screencastFrame", (params) => frames.push(params));
    window.emit(page.pageId, {
      kind: "cdp",
      method: "Page.screencastFrame",
      params: { data: "AAAA", sessionId: 1 },
    });
    expect(frames).toEqual([{ data: "AAAA", sessionId: 1 }]);

    window.results.set("cdp", { data: Buffer.from([1, 2, 3]).toString("base64") });
    expect([...(await page.screenshotPng())]).toEqual([1, 2, 3]);

    await page.close();
    expect(page.isClosed()).toBe(true);
    expect(window.commands("close")).toHaveLength(1);
  });

  test("a window's refusal is the command's error, and nobody but that window is heard", async () => {
    const runtime = createRuntime();
    const window = new FakeWindow(runtime, "client-a");
    runtime.registerHost(window.link);
    const launch = await runtime.launch();
    const page = await launch.instance.newPage({
      browserId: "tab-1",
      workspaceId: "ws",
      viewport: { mode: "responsive" },
    });
    window.failWith.set("goto", "Blocked by the window");
    await expect(page.goto("https://a.test/")).rejects.toThrow("Blocked by the window");

    window.auto = false;
    const pending = page.title();
    const request = window.commands("title").at(-1)!;
    runtime.receiveResponse(
      {
        type: "browser.page.command.response",
        payload: { requestId: request.requestId, pageId: request.pageId, result: "stranger" },
      },
      "someone-else",
    );
    const loads = vi.fn();
    page.on("load", loads);
    runtime.receiveEvent(page.pageId, { kind: "load" }, "someone-else");
    expect(loads).not.toHaveBeenCalled();
    window.answer(request);
    expect(await pending).toBe("A page");
  });

  test("a command nobody answers fails after the timeout", async () => {
    const runtime = createRuntime({ commandTimeoutMs: 30 });
    const window = new FakeWindow(runtime, "client-a");
    window.auto = false;
    runtime.registerHost(window.link);
    const launch = await runtime.launch();
    const opening = launch.instance.newPage({
      browserId: "tab-1",
      workspaceId: "ws",
      viewport: { mode: "responsive" },
    });
    await expect(opening).rejects.toThrow("did not answer open within 30 ms");
  });

  test("when the window leaves, its pages close and the instance reports itself gone", async () => {
    const runtime = createRuntime();
    const window = new FakeWindow(runtime, "client-a");
    const unregister = runtime.registerHost(window.link);
    const launch = await runtime.launch();
    const gone = vi.fn();
    launch.instance.onDisconnected(gone);
    const page = await launch.instance.newPage({
      browserId: "tab-1",
      workspaceId: "ws",
      viewport: { mode: "responsive" },
    });
    const closed = vi.fn();
    page.on("close", closed);
    window.auto = false;
    const hanging = page.title();
    unregister();
    expect(closed).toHaveBeenCalledTimes(1);
    expect(gone).toHaveBeenCalledTimes(1);
    expect(page.isClosed()).toBe(true);
    await expect(hanging).rejects.toThrow(BROWSER_PAGE_HOST_MISSING_MESSAGE);
    await expect(
      launch.instance.newPage({
        browserId: "tab-2",
        workspaceId: "ws",
        viewport: { mode: "responsive" },
      }),
    ).rejects.toThrow(BROWSER_PAGE_HOST_MISSING_MESSAGE);
  });

  test("a JavaScript dialog opening in the page reaches the dialog listener with accept and dismiss", async () => {
    const runtime = createRuntime();
    const window = new FakeWindow(runtime, "client-a");
    runtime.registerHost(window.link);
    const launch = await runtime.launch();
    const page = await launch.instance.newPage({
      browserId: "tab-1",
      workspaceId: "ws",
      viewport: { mode: "responsive" },
    });
    const dialogs: Array<{ type: string; message: string }> = [];
    page.on("dialog", (dialog) => {
      dialogs.push({ type: dialog.type(), message: dialog.message() });
      void dialog.dismiss();
    });
    window.emit(page.pageId, {
      kind: "cdp",
      method: "Page.javascriptDialogOpening",
      params: { type: "confirm", message: "Sure?" },
    });
    await flushTimers(10);
    expect(dialogs).toEqual([{ type: "confirm", message: "Sure?" }]);
    expect(window.commands("cdp").at(-1)!.command).toEqual({
      kind: "cdp",
      method: "Page.handleJavaScriptDialog",
      params: { accept: false },
    });
  });
});

describe("DaemonBrowserManager over a window", () => {
  test("a tab's page opens in the window, is laid out by it and names the window as its host", async () => {
    const runtime = createRuntime();
    const window = new FakeWindow(runtime, "client-a");
    runtime.registerHost(window.link);
    const manager = await createManager(runtime);

    const tab = await manager.createTab({ workspaceId: "ws", url: "https://a.test/" });
    await flushTimers();
    expect(tab.pageHostClientId).toBe("client-a");
    expect(window.commands("open")).toHaveLength(1);
    expect(window.commands("goto").map((request) => request.command)).toEqual([
      { kind: "goto", url: "https://a.test/" },
    ]);
    // The window lays the page out: no device metrics emulation, no headless user agent.
    const cdpMethods = window
      .commands("cdp")
      .map((request) => request.command)
      .map((command) => (command.kind === "cdp" ? command.method : ""));
    expect(cdpMethods).toContain("Page.enable");
    expect(cdpMethods).not.toContain("Emulation.setDeviceMetricsOverride");
    expect(cdpMethods).not.toContain("Emulation.setUserAgentOverride");
    expect(window.viewports).toEqual([{ mode: "responsive" }]);

    const listed = manager.getTab(tab.id)!;
    expect(listed.pageSize).toEqual({ width: 1000, height: 700 });
    expect(listed.title).toBe("A page");
    expect(listed.url).toBe("https://a.test/");
    expect(listed.isLoading).toBe(false);

    await manager.setViewport(tab.id, { mode: "fixed", width: 390, height: 844 });
    await flushTimers();
    expect(window.viewports.at(-1)).toEqual({ mode: "fixed", width: 390, height: 844 });
    expect(manager.getTab(tab.id)!.pageSize).toEqual({ width: 390, height: 844 });

    // A remote viewer's pane size never resizes a window-hosted page.
    await manager.setViewerSize(tab.id, { width: 500, height: 500, deviceScaleFactor: 2 });
    expect(window.viewports).toHaveLength(3);
    expect(window.viewports.at(-1)).toEqual({ mode: "fixed", width: 390, height: 844 });
    await manager.close();
  });

  test("when the window leaves, the tab says so and opens again in the next window", async () => {
    const runtime = createRuntime();
    const first = new FakeWindow(runtime, "client-a");
    const leave = runtime.registerHost(first.link);
    const manager = await createManager(runtime);
    const tab = await manager.createTab({ workspaceId: "ws", url: "https://a.test/" });
    await flushTimers();

    leave();
    await flushTimers();
    const gone = manager.getTab(tab.id)!;
    expect(gone.pageHostClientId).toBeNull();
    expect(gone.lastError).toBe(
      "The work window closed; the tab opens again once a window on this Mac is back.",
    );

    const second = new FakeWindow(runtime, "client-b");
    runtime.registerHost(second.link);
    expect(await manager.prepareTab(tab.id)).toBe(true);
    await flushTimers();
    expect(second.commands("open")).toHaveLength(1);
    expect(manager.getTab(tab.id)!.pageHostClientId).toBe("client-b");
    await manager.close();
  });

  test("with no window a new tab is listed with the reason, and opens once a window arrives", async () => {
    const runtime = createRuntime();
    const manager = await createManager(runtime);
    const tab = await manager.createTab({ workspaceId: "ws", url: "https://a.test/" });
    expect(tab.lastError).toBe(BROWSER_PAGE_HOST_MISSING_MESSAGE);
    expect(tab.pageHostClientId).toBeNull();

    const window = new FakeWindow(runtime, "client-a");
    runtime.registerHost(window.link);
    expect(await manager.prepareTab(tab.id)).toBe(true);
    await flushTimers();
    expect(manager.getTab(tab.id)!.lastError).toBeNull();
    expect(window.commands("goto")).toHaveLength(1);
    await manager.close();
  });
});
