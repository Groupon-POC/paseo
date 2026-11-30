// Changed for Groupon Desk (fork of Paseo, Apache-2.0): a plugin's browser opens in the daemon when the daemon hosts browser tabs.
import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useSessionStore } from "@/stores/session-store";
import { resolveWorkspaceMapKeyByIdentity } from "@/utils/workspace-identity";
import { useMemo } from "react";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { navigateToAgent } from "@/utils/navigate-to-agent";

import { getIsElectron } from "@/constants/platform";
import { createWorkspaceBrowser } from "@/desktop/browser/store";
import { useDaemonBrowserAvailable } from "@/desktop/browser/availability";
import { createPluginHostNavigation } from "./host-navigation-model";

async function createDaemonBrowser(input: {
  serverId: string;
  workspaceId: string;
  initialUrl: string;
}): Promise<{ browserId: string }> {
  const client = useSessionStore.getState().sessions[input.serverId]?.client ?? null;
  if (!client) throw new Error("This computer is not connected.");
  const payload = await client.createBrowserTab({
    workspaceId: input.workspaceId,
    url: input.initialUrl,
  });
  if (!payload.tab) throw new Error(payload.error ?? "The computer did not open a browser tab.");
  return { browserId: payload.tab.id };
}

export function usePluginHostNavigation(
  serverId: string,
): NonNullable<PluginSurfaceProps["navigation"]> {
  const daemonBrowserAvailable = useDaemonBrowserAvailable(serverId);
  return useMemo(
    () =>
      createPluginHostNavigation(serverId, {
        // COMPAT(daemonBrowser): remove the Electron webview path after 2027-06-01 once every hand hosts browser tabs.
        browserAvailable: daemonBrowserAvailable || getIsElectron(),
        openAgent: navigateToAgent,
        openWorkspace: navigateToWorkspace,
        createBrowser: daemonBrowserAvailable ? createDaemonBrowser : createWorkspaceBrowser,
        resolveWorkspace: ({ serverId: targetServerId, workspaceId }) =>
          resolveWorkspaceMapKeyByIdentity({
            workspaces: useSessionStore.getState().sessions[targetServerId]?.workspaces,
            workspaceId,
          }),
      }),
    [daemonBrowserAvailable, serverId],
  );
}
