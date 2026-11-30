// Added for Groupon Desk (fork of Paseo, Apache-2.0): whether a workspace's Browser tab lives in the daemon on the agent's Mac, decided once per host.
import type { DaemonServerInfo } from "@/stores/session-store";
import { useSessionStore } from "@/stores/session-store";

/**
 * The daemon hosts browser tabs (`features.daemonBrowser`) and this session may drive them: the
 * tabs share the Mac's one browser profile and its sign-ins, so only the daemon's owner
 * (`daemon.manage`) gets them. Anything else keeps the Electron webview of an old daemon.
 */
export function isDaemonBrowserAvailable(serverInfo: DaemonServerInfo | null | undefined): boolean {
  if (serverInfo?.features?.daemonBrowser !== true) return false;
  return (serverInfo.permissions ?? []).includes("daemon.manage");
}

/** The daemon's own words for why it cannot open browser tabs, or null when it can or does not say. */
export function daemonBrowserUnavailableReason(
  serverInfo: DaemonServerInfo | null | undefined,
): string | null {
  const browser = serverInfo?.capabilities?.browser;
  if (!browser || browser.enabled) return null;
  const reason = browser.reason.trim();
  return reason.length > 0 ? reason : null;
}

export function useDaemonBrowserAvailable(serverId: string | null | undefined): boolean {
  const normalizedServerId = serverId?.trim() ?? "";
  return useSessionStore((state) =>
    isDaemonBrowserAvailable(state.sessions[normalizedServerId]?.serverInfo),
  );
}

export function useDaemonBrowserUnavailableReason(
  serverId: string | null | undefined,
): string | null {
  const normalizedServerId = serverId?.trim() ?? "";
  return useSessionStore((state) =>
    daemonBrowserUnavailableReason(state.sessions[normalizedServerId]?.serverInfo),
  );
}
