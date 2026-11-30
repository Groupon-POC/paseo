// Added for Groupon Desk (fork of Paseo, Apache-2.0).
import { describe, expect, test } from "vitest";
import {
  BrowserInputEventSchema,
  BrowserTabInfoSchema,
  ServerInfoStatusPayloadSchema,
  SessionInboundMessageSchema,
  SessionOutboundMessageSchema,
} from "./messages.js";

const tab = {
  id: "11111111-1111-4111-8111-111111111111",
  workspaceId: "ws_1",
  cwd: "/Users/me/repo",
  url: "https://example.com/",
  title: "Example",
  isLoading: false,
  canGoBack: true,
  canGoForward: false,
  faviconUrl: null,
  lastError: null,
  viewport: { mode: "responsive" as const },
  pageSize: { width: 1024, height: 700 },
  createdAt: 1764510000000,
};

describe("daemon browser tabs protocol", () => {
  test("a tab info parses with both viewport modes", () => {
    expect(BrowserTabInfoSchema.parse(tab)).toEqual(tab);
    expect(
      BrowserTabInfoSchema.parse({ ...tab, viewport: { mode: "fixed", width: 390, height: 844 } })
        .viewport,
    ).toEqual({ mode: "fixed", width: 390, height: 844 });
  });

  test("every browser request is a session inbound message", () => {
    const requests = [
      { type: "browser.list_tabs.request", workspaceId: "ws_1", requestId: "r1" },
      { type: "browser.tabs.subscribe.request", workspaceId: "ws_1", requestId: "r2" },
      {
        type: "browser.create_tab.request",
        workspaceId: "ws_1",
        url: "example.com",
        requestId: "r3",
      },
      { type: "browser.close_tab.request", browserId: tab.id, requestId: "r4" },
      {
        type: "browser.navigate.request",
        browserId: tab.id,
        action: "url",
        url: "https://a.b",
        requestId: "r5",
      },
      { type: "browser.navigate.request", browserId: tab.id, action: "back", requestId: "r6" },
      {
        type: "browser.set_viewport.request",
        browserId: tab.id,
        viewport: { mode: "fixed", width: 390, height: 844 },
        requestId: "r7",
      },
      {
        type: "browser.stream.subscribe.request",
        browserId: tab.id,
        viewer: { width: 800, height: 600, deviceScaleFactor: 2, quality: 60 },
        requestId: "r8",
      },
      { type: "browser.stream.ack", browserId: tab.id, seq: 12 },
      {
        type: "browser.input",
        browserId: tab.id,
        event: { type: "mouse", action: "down", x: 10, y: 20, button: "left", clickCount: 1 },
      },
      {
        type: "browser.input",
        browserId: tab.id,
        event: { type: "wheel", x: 10, y: 20, deltaX: 0, deltaY: 120 },
      },
      {
        type: "browser.input",
        browserId: tab.id,
        event: { type: "key", action: "down", key: "a", code: "KeyA", text: "a" },
      },
      { type: "browser.input", browserId: tab.id, event: { type: "insert_text", text: "héllo" } },
      {
        type: "browser.input",
        browserId: tab.id,
        event: { type: "viewer_size", width: 800, height: 600 },
      },
    ];
    for (const request of requests) {
      expect(SessionInboundMessageSchema.parse(request)).toMatchObject(request);
    }
  });

  test("an unknown input event or navigate action is refused", () => {
    expect(BrowserInputEventSchema.safeParse({ type: "paste", text: "x" }).success).toBe(false);
    expect(
      SessionInboundMessageSchema.safeParse({
        type: "browser.navigate.request",
        browserId: tab.id,
        action: "home",
        requestId: "r",
      }).success,
    ).toBe(false);
  });

  test("every browser answer and push is a session outbound message", () => {
    const messages = [
      {
        type: "browser.list_tabs.response",
        payload: { requestId: "r1", workspaceId: "ws_1", tabs: [tab], error: null },
      },
      {
        type: "browser.tabs.changed",
        payload: { requestId: "r2", subscriptionId: "s1", workspaceId: "ws_1", tabs: [tab] },
      },
      { type: "browser.create_tab.response", payload: { requestId: "r3", tab, error: null } },
      {
        type: "browser.create_tab.response",
        payload: { requestId: "r3", tab: null, error: "No Chrome on this Mac" },
      },
      {
        type: "browser.close_tab.response",
        payload: { requestId: "r4", browserId: tab.id, success: true, error: null },
      },
      {
        type: "browser.navigate.response",
        payload: {
          requestId: "r5",
          browserId: tab.id,
          success: false,
          error: "Blocked unsupported browser URL: file:",
        },
      },
      {
        type: "browser.set_viewport.response",
        payload: { requestId: "r7", browserId: tab.id, success: true, error: null },
      },
      {
        type: "browser.stream.subscribe.response",
        payload: { requestId: "r8", browserId: tab.id, slot: 5, subscriptionId: "s2", error: null },
      },
      {
        type: "browser.stream.subscribe.response",
        payload: { requestId: "r8", browserId: tab.id, error: "Browser tab not found" },
      },
      {
        type: "browser.stream.ended",
        payload: { browserId: tab.id, subscriptionId: "s2", reason: "closed" },
      },
    ];
    for (const message of messages) {
      expect(SessionOutboundMessageSchema.parse(message)).toMatchObject(message);
    }
  });

  test("server_info carries the daemon browser feature and capability, both optional", () => {
    const base = { status: "server_info", serverId: "srv_1" };
    expect(ServerInfoStatusPayloadSchema.parse(base).features).toBeUndefined();
    const parsed = ServerInfoStatusPayloadSchema.parse({
      ...base,
      features: { daemonBrowser: true },
      capabilities: { browser: { enabled: false, reason: "No Chrome on this Mac" } },
    });
    expect(parsed.features?.daemonBrowser).toBe(true);
    expect(parsed.capabilities?.browser).toEqual({
      enabled: false,
      reason: "No Chrome on this Mac",
    });
  });
});

describe("daemon browser tabs protocol: size ceilings", () => {
  test("a viewport, a viewer and a viewer_size over 10000 pixels are refused", () => {
    expect(
      SessionInboundMessageSchema.safeParse({
        type: "browser.set_viewport.request",
        browserId: "b",
        viewport: { mode: "fixed", width: 10_001, height: 100 },
        requestId: "r",
      }).success,
    ).toBe(false);
    expect(
      SessionInboundMessageSchema.safeParse({
        type: "browser.stream.subscribe.request",
        browserId: "b",
        viewer: { width: 100, height: 20_000 },
        requestId: "r",
      }).success,
    ).toBe(false);
    expect(
      BrowserInputEventSchema.safeParse({
        type: "viewer_size",
        width: 100,
        height: 100,
        deviceScaleFactor: 8,
      }).success,
    ).toBe(false);
    expect(
      BrowserInputEventSchema.safeParse({ type: "viewer_size", width: 10_000, height: 10_000 })
        .success,
    ).toBe(true);
  });
});
