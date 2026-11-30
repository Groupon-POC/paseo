// Added for Groupon Desk (fork of Paseo, Apache-2.0): the daemon's browser end to end on a real Chromium: a tab, its frames to a viewer, the agent's snapshot and click through the host, the tab's end.
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import type pino from "pino";
import {
  decodeBrowserFrame,
  type BrowserStreamFrame,
} from "@getpaseo/protocol/binary-frames/index";
import type { SessionInboundMessage, SessionOutboundMessage } from "../server/messages.js";
import { SessionDelivery } from "../server/session/owned-subscriptions/index.js";
import { BrowserSessionController } from "./browser-session-controller.js";
import { DaemonBrowserManager } from "./daemon-browser-manager.js";
import { executeDaemonBrowserCommand } from "./daemon-browser-host.js";
import { createPlaywrightBrowserRuntime, findInstalledChrome } from "./playwright-runtime.js";

const WORKSPACE = "workspace-integration";
const PAGE_HTML = `<!doctype html><html><head><title>Daemon browser fixture</title></head>
<body><h1>Fixture</h1><button id="press" onclick="this.textContent='Pressed'">Press me</button></body></html>`;

async function playwrightChromiumPresent(): Promise<boolean> {
  try {
    const { chromium } = await import("playwright-core");
    return existsSync(chromium.executablePath());
  } catch {
    return false;
  }
}

const chromeInstalled =
  findInstalledChrome({
    platform: process.platform,
    env: process.env,
    homeDirectory: os.homedir(),
  }) !== null;
const browserAvailable = chromeInstalled || (await playwrightChromiumPresent());

function createLogger(): pino.Logger {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } as unknown as pino.Logger;
}

function listen(server: Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("No TCP address"));
        return;
      }
      resolve(address.port);
    });
  });
}

async function waitFor<T>(
  read: () => T | null | undefined,
  timeoutMs: number,
  what: string,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = read();
    if (value !== null && value !== undefined) return value;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

describe.skipIf(!browserAvailable)("daemon browser on a real Chromium", () => {
  let paseoHome: string;
  let server: Server;
  let pageUrl: string;
  let manager: DaemonBrowserManager;

  beforeAll(async () => {
    paseoHome = await mkdtemp(path.join(os.tmpdir(), "paseo-daemon-browser-it-"));
    server = createServer((_request, response) => {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(PAGE_HTML);
    });
    const port = await listen(server);
    pageUrl = `http://127.0.0.1:${port}/fixture`;
    const logger = createLogger();
    manager = new DaemonBrowserManager({
      paseoHome,
      logger,
      runtime: createPlaywrightBrowserRuntime({ paseoHome, logger }),
    });
  });

  afterAll(async () => {
    await manager?.close();
    await new Promise<void>((resolve) => server?.close(() => resolve()));
    if (paseoHome) await rm(paseoHome, { recursive: true, force: true });
  });

  test("a tab streams frames to a viewer and takes the agent's snapshot and click", async () => {
    const messages: SessionOutboundMessage[] = [];
    const frames: BrowserStreamFrame[] = [];
    const frameTimes: number[] = [];
    const source = {};
    const delivery = new SessionDelivery(
      (_source, message) => {
        messages.push(message);
      },
      (_source, bytes) => {
        const frame = decodeBrowserFrame(bytes);
        if (frame) {
          frames.push(frame);
          frameTimes.push(Date.now());
        }
      },
    );
    delivery.attach(source, true);
    const controller = new BrowserSessionController({
      manager,
      emit: (message) => {
        if (!delivery.reply(message)) messages.push(message);
      },
      hasBinaryChannel: () => true,
      allowsPermission: () => true,
      sessionLogger: createLogger(),
    });
    const dispatch = (message: SessionInboundMessage) =>
      delivery.request(source, message, async () => {
        await controller.dispatch(message, delivery);
      });

    const tab = await manager.createTab({ workspaceId: WORKSPACE, url: pageUrl });
    expect(tab.url).toBe(pageUrl);
    await waitFor(
      () => {
        const current = manager.getTab(tab.id);
        return current && !current.isLoading && current.title === "Daemon browser fixture"
          ? current
          : null;
      },
      15_000,
      "the fixture page to load",
    );

    const subscribedAt = Date.now();
    await dispatch({
      type: "browser.stream.subscribe.request",
      browserId: tab.id,
      viewer: { width: 800, height: 600, deviceScaleFactor: 1, quality: 60 },
      requestId: "stream",
    });
    const subscribed = messages.find(
      (message) => message.type === "browser.stream.subscribe.response",
    );
    expect(subscribed?.payload).toMatchObject({ browserId: tab.id, slot: 0, error: null });

    const first = await waitFor(() => frames[0] ?? null, 15_000, "the first frame");
    const timeToFirstFrameMs = frameTimes[0]! - subscribedAt;
    expect(first.image.subarray(0, 3)).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
    expect(first.header).toMatchObject({
      seq: 0,
      deviceWidth: 800,
      deviceHeight: 600,
      deviceScaleFactor: 1,
      format: "jpeg",
    });
    expect(first.header.width).toBeGreaterThan(0);
    expect(first.header.height).toBeGreaterThan(0);
    process.stdout.write(
      `[daemon-browser integration] first frame: ${first.image.byteLength} bytes, ${first.header.width}x${first.header.height} px, ${timeToFirstFrameMs} ms after subscribing\n`,
    );

    const snapshot = await executeDaemonBrowserCommand(
      {
        type: "browser.automation.execute.request",
        requestId: "snapshot",
        workspaceId: WORKSPACE,
        command: { command: "snapshot", args: { browserId: tab.id } },
      },
      manager,
    );
    if (!snapshot.ok || snapshot.result.command !== "snapshot") {
      throw new Error(`Snapshot failed: ${JSON.stringify(snapshot)}`);
    }
    expect(snapshot.result.title).toBe("Daemon browser fixture");
    const buttonLine = snapshot.result.snapshot
      .split("\n")
      .find((line) => line.includes('button "Press me"'));
    expect(buttonLine).toBeDefined();
    const ref = /\[ref=(@e\d+)\]/.exec(buttonLine!)?.[1];
    expect(ref).toBeDefined();

    const clicked = await executeDaemonBrowserCommand(
      {
        type: "browser.automation.execute.request",
        requestId: "click",
        workspaceId: WORKSPACE,
        command: { command: "click", args: { browserId: tab.id, ref: ref!, button: "left" } },
      },
      manager,
    );
    expect(clicked).toMatchObject({
      ok: true,
      result: { command: "click", browserId: tab.id, ref },
    });

    const waited = await executeDaemonBrowserCommand(
      {
        type: "browser.automation.execute.request",
        requestId: "wait",
        workspaceId: WORKSPACE,
        command: {
          command: "wait",
          args: { browserId: tab.id, text: "Pressed", timeoutMs: 5_000 },
        },
      },
      manager,
    );
    expect(waited).toMatchObject({ ok: true, result: { command: "wait", browserId: tab.id } });
    const afterClick = await executeDaemonBrowserCommand(
      {
        type: "browser.automation.execute.request",
        requestId: "snapshot-2",
        workspaceId: WORKSPACE,
        command: { command: "snapshot", args: { browserId: tab.id } },
      },
      manager,
    );
    expect(
      afterClick.ok && afterClick.result.command === "snapshot" ? afterClick.result.snapshot : "",
    ).toContain('button "Pressed"');

    const screenshot = await executeDaemonBrowserCommand(
      {
        type: "browser.automation.execute.request",
        requestId: "screenshot",
        workspaceId: WORKSPACE,
        command: { command: "screenshot", args: { browserId: tab.id, fullPage: false } },
      },
      manager,
    );
    if (!screenshot.ok || screenshot.result.command !== "screenshot") {
      throw new Error(`Screenshot failed: ${JSON.stringify(screenshot)}`);
    }
    expect(screenshot.result.mimeType).toBe("image/png");
    expect(Buffer.from(screenshot.result.dataBase64, "base64").subarray(0, 4)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    );

    await dispatch({ type: "browser.close_tab.request", browserId: tab.id, requestId: "close" });
    expect(
      messages.find((message) => message.type === "browser.close_tab.response")?.payload,
    ).toMatchObject({
      success: true,
      error: null,
    });
    expect(
      messages.find((message) => message.type === "browser.stream.ended")?.payload,
    ).toMatchObject({
      browserId: tab.id,
      reason: "closed",
    });
    expect(manager.listTabs(WORKSPACE)).toEqual([]);
    controller.dispose();
    await delivery.close();
  }, 90_000);
});

if (!browserAvailable) {
  test("daemon browser integration needs Google Chrome or Playwright's Chromium on this machine", () => {
    process.stdout.write(
      "[daemon-browser integration] skipped: no Google Chrome and no Playwright Chromium installed\n",
    );
  });
}
