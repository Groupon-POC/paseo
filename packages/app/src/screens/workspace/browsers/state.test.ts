// Added for Groupon Desk (fork of Paseo, Apache-2.0): the browser tab cache's pure updates and labels.
import type { BrowserTabInfo } from "@getpaseo/protocol/messages";
import { describe, expect, it } from "vitest";
import {
  browserTabLabel,
  buildBrowsersQueryKey,
  canListWorkspaceBrowsers,
  forgetConfirmedCloses,
  hideClosedBrowsers,
  upsertCreatedBrowserPayload,
} from "./state";

function tab(overrides: Partial<BrowserTabInfo>): BrowserTabInfo {
  return {
    id: "browser-a",
    workspaceId: "workspace-a",
    url: "https://example.com/",
    title: "Example",
    isLoading: false,
    canGoBack: false,
    canGoForward: false,
    faviconUrl: null,
    lastError: null,
    viewport: { mode: "responsive" },
    pageSize: null,
    createdAt: 1,
    ...overrides,
  };
}

describe("browsers query state", () => {
  it("keys the cache by server and workspace, the shape the push router reads", () => {
    expect(buildBrowsersQueryKey("mac-a", "workspace-a")).toEqual([
      "browsers",
      "mac-a",
      "workspace-a",
    ]);
  });

  it("lists only when the daemon browser is available and the route is live", () => {
    const live = {
      available: true,
      isRouteFocused: true,
      client: {},
      isConnected: true,
      workspaceId: "workspace-a",
    };
    expect(canListWorkspaceBrowsers(live)).toBe(true);
    expect(canListWorkspaceBrowsers({ ...live, available: false })).toBe(false);
    expect(canListWorkspaceBrowsers({ ...live, client: null })).toBe(false);
    expect(canListWorkspaceBrowsers({ ...live, isConnected: false })).toBe(false);
    expect(canListWorkspaceBrowsers({ ...live, workspaceId: "" })).toBe(false);
  });

  it("hides the tabs this window closed, and the same list when none are", () => {
    const tabs = [tab({ id: "browser-a" }), tab({ id: "browser-b" })];
    expect(hideClosedBrowsers(tabs, new Set(["browser-a"]))).toEqual([tab({ id: "browser-b" })]);
    expect(hideClosedBrowsers(tabs, new Set())).toBe(tabs);
  });

  it("forgets a close once a list arrives without the tab, and keeps the set while it is listed", () => {
    const closed = new Set(["browser-a", "browser-b"]);
    expect(forgetConfirmedCloses(["browser-a", "browser-b", "browser-c"])(closed)).toBe(closed);
    expect(forgetConfirmedCloses(["browser-b"])(closed)).toEqual(new Set(["browser-b"]));
    expect(forgetConfirmedCloses([])(closed)).toEqual(new Set());
    const empty = new Set<string>();
    expect(forgetConfirmedCloses(["browser-a"])(empty)).toBe(empty);
  });

  it("adds a created tab in creation order, replacing a stale copy of itself", () => {
    const created = tab({ id: "browser-b", createdAt: 2, title: "New" });
    const payload = upsertCreatedBrowserPayload({
      current: {
        workspaceId: "workspace-a",
        tabs: [tab({ id: "browser-c", createdAt: 3 }), tab({ id: "browser-b", createdAt: 2 })],
        error: null,
        requestId: "r1",
      },
      tab: created,
      workspaceId: "workspace-a",
    });
    expect(payload.tabs.map((entry) => entry.id)).toEqual(["browser-b", "browser-c"]);
    expect(payload.tabs[0]).toBe(created);
    expect(
      upsertCreatedBrowserPayload({ current: undefined, tab: created, workspaceId: "w" }),
    ).toEqual({
      workspaceId: "w",
      tabs: [created],
      error: null,
      requestId: "browser-create-browser-b",
    });
  });

  it("labels a tab by its title, else its host, else its address", () => {
    expect(browserTabLabel({ title: " Docs ", url: "https://example.com/a" })).toBe("Docs");
    expect(browserTabLabel({ title: "", url: "https://example.com/a" })).toBe("example.com");
    expect(browserTabLabel({ title: "", url: "about:blank" })).toBe("about:blank");
    expect(browserTabLabel({ title: "", url: "not a url" })).toBe("not a url");
  });
});
