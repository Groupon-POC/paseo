// Added for Groupon Desk (fork of Paseo, Apache-2.0): the workspace's daemon-hosted browser tabs, the cache's shape and its pure updates (the terminals' `state.ts`, for browsers).
import type { BrowserListTabsPayload } from "@getpaseo/client/internal/daemon-client";
import type { BrowserTabInfo } from "@getpaseo/protocol/messages";

export type { BrowserListTabsPayload };

export function buildBrowsersQueryKey(serverId: string, workspaceId: string | null) {
  return ["browsers", serverId, workspaceId] as const;
}

export function canListWorkspaceBrowsers(input: {
  available: boolean;
  isRouteFocused: boolean;
  client: unknown;
  isConnected: boolean;
  workspaceId: string;
}): boolean {
  return Boolean(
    input.available &&
    input.isRouteFocused &&
    input.client &&
    input.isConnected &&
    input.workspaceId,
  );
}

export function removeBrowserFromPayload(browserId: string) {
  return function updatePayload(
    current: BrowserListTabsPayload | undefined,
  ): BrowserListTabsPayload | undefined {
    if (!current) {
      return current;
    }
    return { ...current, tabs: current.tabs.filter((tab) => tab.id !== browserId) };
  };
}

export function upsertCreatedBrowserPayload(input: {
  current: BrowserListTabsPayload | undefined;
  tab: BrowserTabInfo;
  workspaceId: string;
}): BrowserListTabsPayload {
  const others = (input.current?.tabs ?? []).filter((tab) => tab.id !== input.tab.id);
  return {
    workspaceId: input.current?.workspaceId ?? input.workspaceId,
    tabs: [...others, input.tab].sort((left, right) => left.createdAt - right.createdAt),
    error: null,
    requestId: input.current?.requestId ?? `browser-create-${input.tab.id}`,
  };
}

/** The tab's label in the strip: its title, else the page's host, else the address itself. */
export function browserTabLabel(input: { title: string; url: string }): string {
  const title = input.title.trim();
  if (title) {
    return title;
  }
  try {
    return new URL(input.url).hostname || input.url;
  } catch {
    return input.url;
  }
}
