// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests of one session hosting browser pages: the owner check, the registration, the command route to the window and the answers and events back.
import { describe, expect, test, vi } from "vitest";
import type pino from "pino";
import type { SessionInboundMessage, SessionOutboundMessage } from "../server/messages.js";
import { SessionDelivery } from "../server/session/owned-subscriptions/index.js";
import {
  BROWSER_PAGE_HOST_OWNER_ONLY_MESSAGE,
  BROWSER_PAGE_HOST_UNAVAILABLE_MESSAGE,
  BrowserPageHostController,
} from "./browser-page-host-controller.js";
import { WindowBrowserRuntime } from "./window-browser-runtime.js";

function createLogger(): pino.Logger {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } as unknown as pino.Logger;
}

function createHarness(options: {
  runtime: WindowBrowserRuntime | null;
  owner?: boolean;
  clientId?: string;
}) {
  const messages: SessionOutboundMessage[] = [];
  const source = {};
  const delivery = new SessionDelivery(
    (_source, message) => {
      messages.push(message);
    },
    () => {},
  );
  delivery.attach(source, true);
  const controller = new BrowserPageHostController({
    runtime: options.runtime,
    clientId: options.clientId ?? "window-1",
    emit: (message) => {
      if (!delivery.reply(message)) messages.push(message);
    },
    allowsPermission: () => options.owner ?? true,
    sessionLogger: createLogger(),
  });
  const dispatch = (message: SessionInboundMessage): Promise<void> =>
    delivery.request(source, message, async () => {
      await controller.dispatch(message, delivery);
    });
  return { controller, delivery, messages, dispatch, source };
}

const REGISTER: SessionInboundMessage = {
  type: "browser.page_host.register.request",
  requestId: "req-1",
  hostKind: "desktop app",
  userAgent: "Mozilla/5.0 Chrome/152",
};

describe("BrowserPageHostController", () => {
  test("a daemon without the runtime refuses to take pages", async () => {
    const harness = createHarness({ runtime: null });
    await expect(harness.dispatch(REGISTER)).rejects.toThrow(BROWSER_PAGE_HOST_UNAVAILABLE_MESSAGE);
  });

  test("only the owner's window may host pages", async () => {
    const runtime = new WindowBrowserRuntime({ logger: createLogger() });
    const harness = createHarness({ runtime, owner: false });
    await expect(harness.dispatch(REGISTER)).rejects.toThrow(BROWSER_PAGE_HOST_OWNER_ONLY_MESSAGE);
    expect(runtime.hasHost()).toBe(false);
  });

  test("a registered window gets a subscription, the daemon's commands ride it and its answers and events come back", async () => {
    const runtime = new WindowBrowserRuntime({ logger: createLogger(), commandTimeoutMs: 1_000 });
    const harness = createHarness({ runtime, clientId: "window-1" });
    await harness.dispatch(REGISTER);
    const response = harness.messages.find(
      (message) => message.type === "browser.page_host.register.response",
    );
    expect(response?.type).toBe("browser.page_host.register.response");
    const subscriptionId =
      response?.type === "browser.page_host.register.response"
        ? response.payload.subscriptionId
        : "";
    expect(subscriptionId).not.toBe("");
    expect(runtime.currentHost()).toMatchObject({
      clientId: "window-1",
      hostKind: "desktop app",
      userAgent: "Mozilla/5.0 Chrome/152",
    });

    const launch = await runtime.launch();
    const opening = launch.instance.newPage({
      browserId: "tab-1",
      workspaceId: "ws",
      viewport: { mode: "responsive" },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const request = harness.messages.find(
      (message) => message.type === "browser.page.command.request",
    );
    expect(request?.type).toBe("browser.page.command.request");
    if (request?.type !== "browser.page.command.request") throw new Error("no request");
    expect(request.subscriptionId).toBe(subscriptionId);
    expect(request.command.kind).toBe("open");

    await harness.dispatch({
      type: "browser.page.command.response",
      payload: { requestId: request.requestId, pageId: request.pageId },
    });
    const page = await opening;
    const loads = vi.fn();
    page.on("load", loads);
    await harness.dispatch({
      type: "browser.page.event",
      pageId: request.pageId,
      event: { kind: "load" },
    });
    expect(loads).toHaveBeenCalledTimes(1);
  });

  test("an answer or an event from a connection that never registered is dropped", async () => {
    const runtime = new WindowBrowserRuntime({ logger: createLogger(), commandTimeoutMs: 50 });
    const host = createHarness({ runtime, clientId: "window-1" });
    await host.dispatch(REGISTER);
    const stranger = createHarness({ runtime, clientId: "window-1" });

    const launch = await runtime.launch();
    const opening = launch.instance.newPage({
      browserId: "tab-1",
      workspaceId: "ws",
      viewport: { mode: "responsive" },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const request = host.messages.find(
      (message) => message.type === "browser.page.command.request",
    );
    if (request?.type !== "browser.page.command.request") throw new Error("no request");
    await stranger.dispatch({
      type: "browser.page.command.response",
      payload: { requestId: request.requestId, pageId: request.pageId },
    });
    await expect(opening).rejects.toThrow("did not answer open within 50 ms");
  });

  test("releasing the registration takes the host away", async () => {
    const runtime = new WindowBrowserRuntime({ logger: createLogger() });
    const harness = createHarness({ runtime });
    await harness.dispatch(REGISTER);
    const response = harness.messages.find(
      (message) => message.type === "browser.page_host.register.response",
    );
    if (response?.type !== "browser.page_host.register.response") throw new Error("no response");
    const subscriptionId = response.payload.subscriptionId;
    await harness.delivery.request(
      harness.source,
      { type: "subscription.release.request", requestId: "req-2", subscriptionId },
      () => harness.delivery.release(subscriptionId),
    );
    expect(runtime.hasHost()).toBe(false);
  });
});
