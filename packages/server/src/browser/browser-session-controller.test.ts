// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests of one session's browser tabs: the owner check, stream slots, frame flow control, tab list pushes and a stream's end.
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import type pino from "pino";
import {
  decodeBrowserFrame,
  type BrowserStreamFrame,
} from "@getpaseo/protocol/binary-frames/index";
import type { SessionInboundMessage, SessionOutboundMessage } from "../server/messages.js";
import { SessionDelivery } from "../server/session/owned-subscriptions/index.js";
import {
  BROWSER_OWNER_ONLY_MESSAGE,
  BrowserSessionController,
  MAX_BROWSER_CLIENT_BUFFERED_BYTES,
} from "./browser-session-controller.js";
import { DaemonBrowserManager } from "./daemon-browser-manager.js";
import { FakeBrowserRuntime, flushTimers } from "./test-utils/fake-browser-runtime.js";

const WORKSPACE_A = "workspace-a";
const homes: string[] = [];

function createLogger(): pino.Logger {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } as unknown as pino.Logger;
}

async function createManager(): Promise<{
  manager: DaemonBrowserManager;
  runtime: FakeBrowserRuntime;
}> {
  const paseoHome = await mkdtemp(path.join(os.tmpdir(), "paseo-browser-controller-"));
  homes.push(paseoHome);
  const runtime = new FakeBrowserRuntime();
  const manager = new DaemonBrowserManager({ paseoHome, logger: createLogger(), runtime });
  return { manager, runtime };
}

interface Harness {
  dispatch(message: SessionInboundMessage): Promise<void>;
  messages: SessionOutboundMessage[];
  frames: BrowserStreamFrame[];
  /** Messages and frames in the order they left, "message:<type>" and "frame:<seq>". */
  order: string[];
  controller: BrowserSessionController;
  delivery: SessionDelivery;
  source: object;
  buffered: { amount: number };
  clock: { now: number };
}

function createHarness(options: {
  manager: DaemonBrowserManager | null;
  allowsPermission?: (permission: string) => boolean;
  hasBinaryChannel?: boolean;
}): Harness {
  const messages: SessionOutboundMessage[] = [];
  const frames: BrowserStreamFrame[] = [];
  const order: string[] = [];
  const buffered = { amount: 0 };
  const clock = { now: 10_000 };
  const source = {};
  const delivery = new SessionDelivery(
    (_source, message) => {
      messages.push(message);
      order.push(`message:${message.type}`);
    },
    (_source, bytes) => {
      const frame = decodeBrowserFrame(bytes);
      if (frame) {
        frames.push(frame);
        order.push(`frame:${frame.header.seq}`);
      }
    },
  );
  delivery.attach(source, true);
  const controller = new BrowserSessionController({
    manager: options.manager,
    emit: (message) => {
      if (!delivery.reply(message)) {
        messages.push(message);
        order.push(`message:${message.type}`);
      }
    },
    hasBinaryChannel: () => options.hasBinaryChannel ?? true,
    allowsPermission: (permission) => options.allowsPermission?.(permission) ?? true,
    sessionLogger: createLogger(),
    getClientBufferedAmount: () => buffered.amount,
    now: () => clock.now,
  });
  return {
    dispatch: (message) =>
      delivery.request(source, message, async () => {
        await controller.dispatch(message, delivery);
      }),
    messages,
    frames,
    order,
    controller,
    delivery,
    source,
    buffered,
    clock,
  };
}

function lastOf<T extends SessionOutboundMessage["type"]>(
  messages: SessionOutboundMessage[],
  type: T,
): Extract<SessionOutboundMessage, { type: T }> {
  const found = messages.findLast((message) => message.type === type);
  if (!found) throw new Error(`No ${type} message was emitted`);
  return found as Extract<SessionOutboundMessage, { type: T }>;
}

afterEach(async () => {
  await Promise.all(homes.splice(0).map((home) => rm(home, { recursive: true, force: true })));
});

describe("who may use the daemon's browser", () => {
  test("a session without daemon.manage is refused on every request and sends no input", async () => {
    const { manager, runtime } = await createManager();
    const harness = createHarness({
      manager,
      allowsPermission: (permission) => permission !== "daemon.manage",
    });

    await harness.dispatch({
      type: "browser.list_tabs.request",
      workspaceId: WORKSPACE_A,
      requestId: "r1",
    });
    await harness.dispatch({
      type: "browser.create_tab.request",
      workspaceId: WORKSPACE_A,
      requestId: "r2",
    });
    await harness.dispatch({
      type: "browser.tabs.subscribe.request",
      workspaceId: WORKSPACE_A,
      requestId: "r3",
    });
    await harness.dispatch({
      type: "browser.stream.subscribe.request",
      browserId: "tab",
      viewer: { width: 800, height: 600 },
      requestId: "r4",
    });
    await harness.dispatch({
      type: "browser.close_tab.request",
      browserId: "tab",
      requestId: "r5",
    });
    await harness.dispatch({
      type: "browser.navigate.request",
      browserId: "tab",
      action: "reload",
      requestId: "r6",
    });
    await harness.dispatch({
      type: "browser.set_viewport.request",
      browserId: "tab",
      viewport: { mode: "responsive" },
      requestId: "r7",
    });
    await harness.dispatch({
      type: "browser.input",
      browserId: "tab",
      event: { type: "insert_text", text: "x" },
    });

    expect(lastOf(harness.messages, "browser.list_tabs.response").payload).toEqual({
      requestId: "r1",
      workspaceId: WORKSPACE_A,
      tabs: [],
      error: BROWSER_OWNER_ONLY_MESSAGE,
    });
    expect(lastOf(harness.messages, "browser.create_tab.response").payload).toEqual({
      requestId: "r2",
      tab: null,
      error: BROWSER_OWNER_ONLY_MESSAGE,
    });
    expect(lastOf(harness.messages, "rpc_error").payload).toEqual({
      requestId: "r3",
      requestType: "browser.tabs.subscribe.request",
      error: BROWSER_OWNER_ONLY_MESSAGE,
      code: "access_denied",
    });
    expect(lastOf(harness.messages, "browser.stream.subscribe.response").payload).toEqual({
      browserId: "tab",
      error: BROWSER_OWNER_ONLY_MESSAGE,
      requestId: "r4",
    });
    expect(lastOf(harness.messages, "browser.close_tab.response").payload.error).toBe(
      BROWSER_OWNER_ONLY_MESSAGE,
    );
    expect(lastOf(harness.messages, "browser.navigate.response").payload.error).toBe(
      BROWSER_OWNER_ONLY_MESSAGE,
    );
    expect(lastOf(harness.messages, "browser.set_viewport.response").payload.error).toBe(
      BROWSER_OWNER_ONLY_MESSAGE,
    );
    expect(runtime.launches).toHaveLength(0);
    expect(manager.listTabs(WORKSPACE_A)).toEqual([]);
    await manager.close();
  });

  test("a daemon without a browser says so", async () => {
    const harness = createHarness({ manager: null });
    await harness.dispatch({
      type: "browser.create_tab.request",
      workspaceId: WORKSPACE_A,
      requestId: "r1",
    });
    expect(lastOf(harness.messages, "browser.create_tab.response").payload.error).toBe(
      "Browser tabs are not available on this daemon",
    );
  });

  test("a message that is not the browser's is not handled", async () => {
    const harness = createHarness({ manager: null });
    expect(
      harness.controller.dispatch({ type: "ping", requestId: "p" }, harness.delivery),
    ).toBeUndefined();
  });
});

describe("tabs", () => {
  test("a subscription answers with the snapshot and pushes every later change", async () => {
    const { manager } = await createManager();
    const harness = createHarness({ manager });

    await harness.dispatch({
      type: "browser.tabs.subscribe.request",
      workspaceId: WORKSPACE_A,
      requestId: "sub",
    });
    const snapshot = lastOf(harness.messages, "browser.tabs.changed");
    expect(snapshot.payload).toMatchObject({
      requestId: "sub",
      workspaceId: WORKSPACE_A,
      tabs: [],
    });
    expect(snapshot.payload.subscriptionId).toEqual(expect.any(String));
    expect(harness.controller.getMetrics().tabsSubscriptionCount).toBe(1);

    await harness.dispatch({
      type: "browser.create_tab.request",
      workspaceId: WORKSPACE_A,
      url: "https://a.test/",
      requestId: "create",
    });
    const created = lastOf(harness.messages, "browser.create_tab.response").payload;
    expect(created.error).toBeNull();
    expect(created.tab).toMatchObject({ url: "https://a.test/", workspaceId: WORKSPACE_A });
    await flushTimers();
    const pushed = lastOf(harness.messages, "browser.tabs.changed");
    expect(pushed.payload.requestId).toBeUndefined();
    expect(pushed.payload.tabs.map((tab) => tab.id)).toEqual([created.tab!.id]);

    await harness.dispatch({
      type: "browser.list_tabs.request",
      workspaceId: WORKSPACE_A,
      requestId: "list",
    });
    expect(lastOf(harness.messages, "browser.list_tabs.response").payload.tabs).toHaveLength(1);

    await harness.dispatch({
      type: "browser.navigate.request",
      browserId: created.tab!.id,
      action: "url",
      url: "b.test",
      requestId: "nav",
    });
    expect(lastOf(harness.messages, "browser.navigate.response").payload).toEqual({
      requestId: "nav",
      browserId: created.tab!.id,
      success: true,
      error: null,
    });
    await harness.dispatch({
      type: "browser.set_viewport.request",
      browserId: created.tab!.id,
      viewport: { mode: "fixed", width: 1024, height: 768 },
      requestId: "vp",
    });
    expect(lastOf(harness.messages, "browser.set_viewport.response").payload.success).toBe(true);
    await harness.dispatch({
      type: "browser.navigate.request",
      browserId: "missing",
      action: "reload",
      requestId: "nav2",
    });
    expect(lastOf(harness.messages, "browser.navigate.response").payload).toMatchObject({
      success: false,
      error: "Browser tab missing not found",
    });

    await harness.delivery.releaseFamily("browser-tabs");
    expect(harness.controller.getMetrics().tabsSubscriptionCount).toBe(0);
    await manager.close();
  });
});

describe("streams", () => {
  async function openStream(
    harness: Harness,
    manager: DaemonBrowserManager,
    viewer = { width: 800, height: 600 },
  ) {
    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    await harness.dispatch({
      type: "browser.stream.subscribe.request",
      browserId: tab.id,
      viewer,
      requestId: `stream-${tab.id}`,
    });
    const response = lastOf(harness.messages, "browser.stream.subscribe.response").payload;
    if (response.error !== null) throw new Error(response.error);
    return { tab, response };
  }

  test("a subscription takes a slot, sizes the page to the viewer and starts the screencast at its pixels", async () => {
    const { manager, runtime } = await createManager();
    const harness = createHarness({ manager });

    const { tab, response } = await openStream(harness, manager, {
      width: 1400,
      height: 900,
      deviceScaleFactor: 2,
      quality: 80,
    });

    expect(response).toEqual({
      browserId: tab.id,
      slot: 0,
      subscriptionId: expect.any(String),
      error: null,
      requestId: `stream-${tab.id}`,
    });
    const cdp = runtime.currentPages[0]!.cdp;
    expect(cdp.commandsNamed("Emulation.setDeviceMetricsOverride").at(-1)?.params).toEqual({
      width: 1400,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    });
    expect(cdp.commandsNamed("Page.startScreencast").at(-1)?.params).toEqual({
      format: "jpeg",
      quality: 80,
      maxWidth: 2560,
      maxHeight: 1600,
      everyNthFrame: 1,
    });
    expect(harness.controller.getMetrics().streamSubscriptionCount).toBe(1);
    await manager.close();
  });

  test("two frames go out at once, a third waits for an ack and only the newest is kept", async () => {
    const { manager, runtime } = await createManager();
    const harness = createHarness({ manager });
    const { tab } = await openStream(harness, manager);
    const page = runtime.currentPages[0]!;

    page.emitScreencastFrame({ width: 800, height: 600 });
    page.emitScreencastFrame({ width: 801, height: 600 });
    expect(harness.frames).toHaveLength(2);
    expect(harness.frames[0]).toMatchObject({
      slot: 0,
      header: {
        seq: 0,
        width: 800,
        height: 600,
        deviceWidth: 800,
        deviceHeight: 600,
        deviceScaleFactor: 1,
        format: "jpeg",
      },
    });
    expect(harness.frames[0]!.image.subarray(0, 3)).toEqual(new Uint8Array([0xff, 0xd8, 0xff]));
    expect(harness.frames[1]!.header).toMatchObject({ seq: 1, width: 801 });

    page.emitScreencastFrame({ width: 802, height: 600 });
    page.emitScreencastFrame({ width: 803, height: 600 });
    expect(harness.frames).toHaveLength(2);

    await harness.dispatch({ type: "browser.stream.ack", browserId: tab.id, seq: 0 });
    expect(harness.frames).toHaveLength(3);
    expect(harness.frames[2]!.header).toMatchObject({ seq: 2, width: 803 });

    page.emitScreencastFrame({ width: 804, height: 600 });
    expect(harness.frames).toHaveLength(3);
    await harness.dispatch({ type: "browser.stream.ack", browserId: tab.id, seq: 2 });
    expect(harness.frames).toHaveLength(4);
    expect(harness.frames[3]!.header).toMatchObject({ seq: 3, width: 804 });
    page.emitScreencastFrame({ width: 805, height: 600 });
    expect(harness.frames[4]!.header).toMatchObject({ seq: 4, width: 805 });
    await manager.close();
  });

  test("an ack of the second in-flight frame clears both", async () => {
    const { manager, runtime } = await createManager();
    const harness = createHarness({ manager });
    const { tab } = await openStream(harness, manager);
    const page = runtime.currentPages[0]!;
    page.emitScreencastFrame({ width: 800, height: 600 });
    page.emitScreencastFrame({ width: 801, height: 600 });
    page.emitScreencastFrame({ width: 802, height: 600 });
    expect(harness.frames).toHaveLength(2);

    await harness.dispatch({ type: "browser.stream.ack", browserId: tab.id, seq: 1 });
    expect(harness.frames).toHaveLength(3);
    expect(harness.frames[2]!.header).toMatchObject({ seq: 2, width: 802 });
    page.emitScreencastFrame({ width: 803, height: 600 });
    expect(harness.frames).toHaveLength(4);
    page.emitScreencastFrame({ width: 804, height: 600 });
    expect(harness.frames).toHaveLength(4);
    await manager.close();
  });

  test("M3: a viewer joining a running screencast gets the newest frame right after its response", async () => {
    const { manager, runtime } = await createManager();
    const first = createHarness({ manager });
    const { tab } = await openStream(first, manager);
    const page = runtime.currentPages[0]!;
    page.emitScreencastFrame({ width: 800, height: 600 });
    page.emitScreencastFrame({ width: 801, height: 600 });

    const late = createHarness({ manager });
    await late.dispatch({
      type: "browser.stream.subscribe.request",
      browserId: tab.id,
      viewer: { width: 800, height: 600 },
      requestId: "late",
    });

    expect(late.order).toEqual(["message:browser.stream.subscribe.response", "frame:0"]);
    expect(late.frames[0]!.header).toMatchObject({ seq: 0, width: 801 });
    expect(first.frames).toHaveLength(2);
    await manager.close();
  });

  test("M3: the first frame waits for the response, which always leaves first", async () => {
    const { manager } = await createManager();
    const harness = createHarness({ manager });
    await openStream(harness, manager);
    const subscribeIndex = harness.order.indexOf("message:browser.stream.subscribe.response");
    expect(subscribeIndex).toBeGreaterThanOrEqual(0);
    expect(harness.order.slice(0, subscribeIndex).some((entry) => entry.startsWith("frame:"))).toBe(
      false,
    );
    await manager.close();
  });

  test("an ack that never comes stops blocking after a second", async () => {
    const { manager, runtime } = await createManager();
    const harness = createHarness({ manager });
    await openStream(harness, manager);
    const page = runtime.currentPages[0]!;

    page.emitScreencastFrame({ width: 800, height: 600 });
    harness.clock.now += 999;
    page.emitScreencastFrame({ width: 801, height: 600 });
    page.emitScreencastFrame({ width: 802, height: 600 });
    expect(harness.frames).toHaveLength(2);
    harness.clock.now += 1;
    page.emitScreencastFrame({ width: 803, height: 600 });
    expect(harness.frames).toHaveLength(3);
    expect(harness.frames[2]!.header).toMatchObject({ seq: 2, width: 803 });
    page.emitScreencastFrame({ width: 804, height: 600 });
    expect(harness.frames).toHaveLength(3);
    await manager.close();
  });

  test("a backed-up socket holds the frame until it drains", async () => {
    const { manager, runtime } = await createManager();
    const harness = createHarness({ manager });
    const { tab } = await openStream(harness, manager);
    const page = runtime.currentPages[0]!;

    harness.buffered.amount = MAX_BROWSER_CLIENT_BUFFERED_BYTES + 1;
    page.emitScreencastFrame({ width: 800, height: 600 });
    page.emitScreencastFrame({ width: 801, height: 600 });
    expect(harness.frames).toHaveLength(0);

    harness.buffered.amount = 0;
    await harness.dispatch({ type: "browser.stream.ack", browserId: tab.id, seq: 0 });
    expect(harness.frames).toHaveLength(1);
    expect(harness.frames[0]!.header).toMatchObject({ seq: 0, width: 801 });
    await manager.close();
  });

  test("the viewer's new pane size resizes the page and the screencast", async () => {
    const { manager, runtime } = await createManager();
    const harness = createHarness({ manager });
    const { tab } = await openStream(harness, manager);
    const cdp = runtime.currentPages[0]!.cdp;

    await harness.dispatch({
      type: "browser.input",
      browserId: tab.id,
      event: { type: "viewer_size", width: 1200, height: 900, deviceScaleFactor: 2 },
    });
    await flushTimers(10);

    expect(cdp.commandsNamed("Emulation.setDeviceMetricsOverride").at(-1)?.params).toEqual({
      width: 1200,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    });
    expect(cdp.commandsNamed("Page.startScreencast").at(-1)?.params).toMatchObject({
      maxWidth: 2400,
      maxHeight: 1600,
    });
    await harness.dispatch({
      type: "browser.input",
      browserId: tab.id,
      event: { type: "mouse", action: "down", x: 3, y: 4, button: "left" },
    });
    await flushTimers(10);
    expect(cdp.commandsNamed("Input.dispatchMouseEvent").at(-1)?.params).toMatchObject({
      type: "mousePressed",
      x: 3,
      y: 4,
    });
    await manager.close();
  });

  test("closing the tab ends the stream and releases its slot", async () => {
    const { manager } = await createManager();
    const harness = createHarness({ manager });
    const { tab, response } = await openStream(harness, manager);

    await harness.dispatch({
      type: "browser.close_tab.request",
      browserId: tab.id,
      requestId: "close",
    });

    expect(lastOf(harness.messages, "browser.close_tab.response").payload).toEqual({
      requestId: "close",
      browserId: tab.id,
      success: true,
      error: null,
    });
    expect(lastOf(harness.messages, "browser.stream.ended").payload).toEqual({
      browserId: tab.id,
      subscriptionId: response.subscriptionId,
      reason: "closed",
    });
    expect(harness.controller.getMetrics().streamSubscriptionCount).toBe(0);
    await manager.close();
  });

  test("the browser's exit ends the stream with its reason", async () => {
    const { manager, runtime } = await createManager();
    const harness = createHarness({ manager });
    const { tab } = await openStream(harness, manager);

    runtime.launches[0]!.disconnect();

    expect(lastOf(harness.messages, "browser.stream.ended").payload).toMatchObject({
      browserId: tab.id,
      reason: "browser exited",
    });
    expect(harness.controller.getMetrics().streamSubscriptionCount).toBe(0);
    await manager.close();
  });

  test("a session's end releases its streams but closes no tab", async () => {
    const { manager, runtime } = await createManager();
    const harness = createHarness({ manager });
    const { tab } = await openStream(harness, manager);

    harness.controller.dispose();
    await harness.delivery.close();
    await flushTimers(10);

    expect(harness.controller.getMetrics().streamSubscriptionCount).toBe(0);
    expect(runtime.currentPages[0]!.cdp.commandsNamed("Page.stopScreencast")).toHaveLength(1);
    expect(runtime.currentPages[0]!.closed).toBe(false);
    expect(manager.listTabs(WORKSPACE_A).map((entry) => entry.id)).toEqual([tab.id]);
    await manager.close();
  });

  test("an unknown tab, a missing binary channel and exhausted slots are refused", async () => {
    const { manager } = await createManager();
    const harness = createHarness({ manager });
    await harness.dispatch({
      type: "browser.stream.subscribe.request",
      browserId: "missing",
      viewer: { width: 10, height: 10 },
      requestId: "s1",
    });
    expect(lastOf(harness.messages, "browser.stream.subscribe.response").payload).toEqual({
      browserId: "missing",
      error: "Browser tab not found",
      requestId: "s1",
    });

    const tab = await manager.createTab({ workspaceId: WORKSPACE_A });
    const noBinary = createHarness({ manager, hasBinaryChannel: false });
    await noBinary.dispatch({
      type: "browser.stream.subscribe.request",
      browserId: tab.id,
      viewer: { width: 10, height: 10 },
      requestId: "s2",
    });
    expect(lastOf(noBinary.messages, "browser.stream.subscribe.response").payload).toMatchObject({
      error: "Browser streams need a binary channel",
    });

    for (let index = 0; index < 256; index += 1) {
      await harness.dispatch({
        type: "browser.stream.subscribe.request",
        browserId: tab.id,
        viewer: { width: 10, height: 10 },
        requestId: `slot-${index}`,
      });
    }
    expect(harness.controller.getMetrics().streamSubscriptionCount).toBe(256);
    await harness.dispatch({
      type: "browser.stream.subscribe.request",
      browserId: tab.id,
      viewer: { width: 10, height: 10 },
      requestId: "one-too-many",
    });
    expect(lastOf(harness.messages, "browser.stream.subscribe.response").payload).toEqual({
      browserId: tab.id,
      error: "No browser stream slots available",
      requestId: "one-too-many",
    });
    await manager.close();
  });
});
