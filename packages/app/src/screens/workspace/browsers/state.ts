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

/**
 * A tab this window closed stays hidden until a list from the daemon arrives without it: a push
 * queued before the close still carries the old list, and must not bring the tab back. A list
 * with the id after that confirmation is a tab opened again elsewhere, and shows.
 */
export function forgetConfirmedCloses(listedBrowserIds: readonly string[]) {
  return function update(closedBrowserIds: Set<string>): Set<string> {
    if (closedBrowserIds.size === 0) {
      return closedBrowserIds;
    }
    const listed = new Set(listedBrowserIds);
    const stillListed = [...closedBrowserIds].filter((browserId) => listed.has(browserId));
    return stillListed.length === closedBrowserIds.size ? closedBrowserIds : new Set(stillListed);
  };
}

export function hideClosedBrowsers(
  tabs: BrowserTabInfo[],
  closedBrowserIds: ReadonlySet<string>,
): BrowserTabInfo[] {
  if (closedBrowserIds.size === 0) {
    return tabs;
  }
  return tabs.filter((tab) => !closedBrowserIds.has(tab.id));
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
