// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests of the daemon's browser as a host of the agent's browser tools, against the in-memory browser.
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import type pino from "pino";
import type {
  BrowserAutomationCommand,
  BrowserAutomationExecuteRequest,
  BrowserAutomationExecuteResponse,
} from "@getpaseo/protocol/browser-automation/rpc-schemas";
import { BrowserToolsBroker } from "../server/browser-tools/broker.js";
import { DaemonBrowserManager } from "./daemon-browser-manager.js";
import {
  DAEMON_BROWSER_HOST_ID,
  createDaemonBrowserHost,
  executeDaemonBrowserCommand,
} from "./daemon-browser-host.js";
import { FakeBrowserRuntime } from "./test-utils/fake-browser-runtime.js";

const WORKSPACE_A = "workspace-a";
const homes: string[] = [];

function createLogger(): pino.Logger {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } as unknown as pino.Logger;
}

async function createManager() {
  const paseoHome = await mkdtemp(path.join(os.tmpdir(), "paseo-browser-host-"));
  homes.push(paseoHome);
  const runtime = new FakeBrowserRuntime();
  const manager = new DaemonBrowserManager({ paseoHome, logger: createLogger(), runtime });
  return { manager, runtime };
}

function request(
  command: BrowserAutomationCommand,
  input: { requestId?: string; workspaceId?: string; cwd?: string } = {},
): BrowserAutomationExecuteRequest {
  return {
    type: "browser.automation.execute.request",
    requestId: input.requestId ?? `req-${command.command}`,
    workspaceId: input.workspaceId ?? WORKSPACE_A,
    ...(input.cwd ? { cwd: input.cwd } : {}),
    command,
  };
}

afterEach(async () => {
  await Promise.all(homes.splice(0).map((home) => rm(home, { recursive: true, force: true })));
});

describe("executeDaemonBrowserCommand", () => {
  test("new_tab opens a tab in the workspace, list_tabs names it active", async () => {
    const { manager, runtime } = await createManager();

    const created = await executeDaemonBrowserCommand(
      request({ command: "new_tab", args: { url: "https://a.test/form" } }, { cwd: "/repo" }),
      manager,
    );

    expect(created).toEqual({
      requestId: "req-new_tab",
      ok: true,
      result: {
        command: "new_tab",
        browserId: expect.any(String),
        workspaceId: WORKSPACE_A,
        url: "https://a.test/form",
      },
    });
    const browserId =
      created.ok && created.result.command === "new_tab" ? created.result.browserId : "";
    expect(manager.getTab(browserId)?.cwd).toBe("/repo");
    expect(runtime.currentPages[0]?.navigations).toEqual(["https://a.test/form"]);

    const listed = await executeDaemonBrowserCommand(
      request({ command: "list_tabs", args: {} }),
      manager,
    );
    expect(listed).toEqual({
      requestId: "req-list_tabs",
      ok: true,
      result: {
        command: "list_tabs",
        tabs: [
          {
            browserId,
            workspaceId: WORKSPACE_A,
            url: "https://a.test/form",
            title: "",
            isActive: true,
            isLoading: false,
            canGoBack: false,
            canGoForward: false,
          },
        ],
      },
    });
    expect(
      await executeDaemonBrowserCommand(
        request({ command: "list_tabs", args: {} }, { workspaceId: "other" }),
        manager,
      ),
    ).toMatchObject({ ok: true, result: { command: "list_tabs", tabs: [] } });
    await manager.close();
  });

  test("new_tab and list_tabs without a workspace, and a foreign scheme, are refused", async () => {
    const { manager } = await createManager();
    const noWorkspace: BrowserAutomationExecuteRequest = {
      type: "browser.automation.execute.request",
      requestId: "req",
      command: { command: "new_tab", args: {} },
    };
    expect(await executeDaemonBrowserCommand(noWorkspace, manager)).toMatchObject({
      ok: false,
      error: { code: "browser_unsupported", message: "browser_new_tab needs a workspace." },
    });
    expect(
      await executeDaemonBrowserCommand(
        { ...noWorkspace, command: { command: "list_tabs", args: {} } },
        manager,
      ),
    ).toMatchObject({ ok: false, error: { code: "browser_unsupported" } });
    await manager.close();
  });

  test("navigate, snapshot, click and screenshot run against the tab's page", async () => {
    const { manager, runtime } = await createManager();
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A, url: "https://a.test/" });
    const page = runtime.currentPages[0]!;
    page.currentTitle = "Fixture";
    page.snapshotNodes = [{ role: "button", tagName: "button", name: "Press me", ref: "@e1" }];

    const navigated = await executeDaemonBrowserCommand(
      request({ command: "navigate", args: { browserId: tab.id, url: "https://a.test/page" } }),
      manager,
    );
    expect(navigated).toMatchObject({
      ok: true,
      result: { command: "navigate", browserId: tab.id, url: "https://a.test/page" },
    });
    expect(page.navigations.at(-1)).toBe("https://a.test/page");

    const snapshot = await executeDaemonBrowserCommand(
      request({ command: "snapshot", args: { browserId: tab.id } }),
      manager,
    );
    expect(snapshot).toMatchObject({
      ok: true,
      result: {
        command: "snapshot",
        browserId: tab.id,
        workspaceId: WORKSPACE_A,
        url: "https://a.test/page",
        title: "Fixture",
        snapshot: ['- document "Fixture"', '  - button "Press me" [ref=@e1]'].join("\n"),
      },
    });

    const clicked = await executeDaemonBrowserCommand(
      request({ command: "click", args: { browserId: tab.id, ref: "@e1", button: "left" } }),
      manager,
    );
    expect(clicked).toMatchObject({
      ok: true,
      result: { command: "click", browserId: tab.id, ref: "@e1", x: 40, y: 30 },
    });
    expect(
      page.cdp.commandsNamed("Input.dispatchMouseEvent").map((command) => command.params?.type),
    ).toEqual(["mouseMoved", "mousePressed", "mouseReleased"]);

    const screenshot = await executeDaemonBrowserCommand(
      request({ command: "screenshot", args: { browserId: tab.id, fullPage: false } }),
      manager,
    );
    expect(screenshot).toMatchObject({
      ok: true,
      result: { command: "screenshot", browserId: tab.id, mimeType: "image/png" },
    });
    await manager.close();
  });

  test("close_tab, resize and an unknown tab", async () => {
    const { manager } = await createManager();
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });

    expect(
      await executeDaemonBrowserCommand(
        request({ command: "resize", args: { browserId: tab.id, width: 1024, height: 768 } }),
        manager,
      ),
    ).toEqual({
      requestId: "req-resize",
      ok: true,
      result: { command: "resize", browserId: tab.id, width: 1024, height: 768 },
    });
    expect(manager.getTab(tab.id)?.viewport).toEqual({ mode: "fixed", width: 1024, height: 768 });

    expect(
      await executeDaemonBrowserCommand(
        request({ command: "close_tab", args: { browserId: tab.id } }),
        manager,
      ),
    ).toEqual({
      requestId: "req-close_tab",
      ok: true,
      result: { command: "close_tab", browserId: tab.id },
    });
    expect(manager.listTabs(WORKSPACE_A)).toEqual([]);

    const missing = "11111111-1111-4111-8111-111111111111";
    for (const command of [
      { command: "close_tab", args: { browserId: missing } },
      { command: "snapshot", args: { browserId: missing } },
      { command: "resize", args: { browserId: missing, width: 1, height: 1 } },
    ] as const) {
      expect(await executeDaemonBrowserCommand(request(command), manager)).toMatchObject({
        ok: false,
        error: { code: "browser_tab_not_found" },
      });
    }
    await manager.close();
  });

  test("a stored tab's page opens on the first command after a restart", async () => {
    const first = await createManager();
    const paseoHome = homes.at(-1)!;
    const tab = await first.manager.createTab({ workspaceId: WORKSPACE_A, url: "https://a.test/" });
    await first.manager.flushPersistence();
    await first.manager.close();

    const runtime = new FakeBrowserRuntime();
    const manager = new DaemonBrowserManager({ paseoHome, logger: createLogger(), runtime });
    const result = await executeDaemonBrowserCommand(
      request({ command: "snapshot", args: { browserId: tab.id } }),
      manager,
    );
    expect(result).toMatchObject({
      ok: true,
      result: { command: "snapshot", url: "https://a.test/" },
    });
    expect(runtime.launches).toHaveLength(1);
    await manager.close();
  });
});

describe("the host in the broker", () => {
  test("a broker request is executed in-process and answered through the broker", async () => {
    const { manager } = await createManager();
    const broker = new BrowserToolsBroker({ defaultTimeoutMs: 2_000 });
    const host = createDaemonBrowserHost({ manager, broker, logger: createLogger() });
    const unregister = broker.registerClient(host);

    const created = await broker.execute({
      workspaceId: WORKSPACE_A,
      cwd: "/repo",
      command: { command: "new_tab", args: { url: "https://a.test/" } },
    });
    expect(created).toMatchObject({
      ok: true,
      result: { command: "new_tab", workspaceId: WORKSPACE_A },
    });
    const listed = await broker.execute({
      workspaceId: WORKSPACE_A,
      command: { command: "list_tabs", args: {} },
    });
    expect(listed).toMatchObject({
      ok: true,
      result: { command: "list_tabs", tabs: [expect.objectContaining({ url: "https://a.test/" })] },
    });
    expect(host.id).toBe(DAEMON_BROWSER_HOST_ID);
    expect(host.resident).toBe(true);
    unregister();
    await manager.close();
  });

  test("a failure inside the engine is answered as a browser error, not dropped", async () => {
    const { manager } = await createManager();
    const responses: BrowserAutomationExecuteResponse[] = [];
    const host = createDaemonBrowserHost({
      manager,
      broker: {
        receiveResponse: (response) => {
          responses.push(response);
          return true;
        },
      },
      logger: createLogger(),
    });
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    await manager.close();

    await host.sendBrowserAutomationRequest(
      request({ command: "snapshot", args: { browserId: tab.id } }),
    );

    expect(responses).toHaveLength(1);
    expect(responses[0]!.payload).toMatchObject({ requestId: "req-snapshot", ok: false });
  });
});
