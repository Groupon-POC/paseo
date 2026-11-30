// Changed for Groupon Desk (fork of Paseo, Apache-2.0): a plugin's openBrowser also opens a tab the daemon hosts, which takes a round trip.
import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import type { NavigateToWorkspaceInput } from "@/stores/navigation-active-workspace-store";
import { isHttpUrl } from "@/utils/http-url";

interface HostNavigationOwner {
  browserAvailable: boolean;
  openAgent(input: { serverId: string; agentId: string }): void;
  openWorkspace(input: NavigateToWorkspaceInput): void;
  resolveWorkspace(input: { serverId: string; workspaceId: string }): string | null;
  /** Synchronous for the window's own webview, a promise when the daemon opens the tab. */
  createBrowser(input: {
    serverId: string;
    workspaceId: string;
    initialUrl: string;
  }): { browserId: string } | Promise<{ browserId: string }>;
}

export function createPluginHostNavigation(
  serverId: string,
  owner: HostNavigationOwner,
): NonNullable<PluginSurfaceProps["navigation"]> {
  return {
    openAgent: ({ agentId, serverId: targetServerId }) =>
      owner.openAgent({ serverId: targetServerId ?? serverId, agentId }),
    openWorkspace: ({ workspaceId, serverId: targetServerId }) =>
      owner.openWorkspace({ serverId: targetServerId ?? serverId, workspaceId }),
    openBrowser: owner.browserAvailable
      ? ({ url, workspaceId, serverId: targetServerId }) => {
          if (!isHttpUrl(url)) throw new Error("Only absolute HTTP(S) URLs are supported.");
          if (!workspaceId.trim()) throw new Error("workspaceId is required.");
          const destinationServerId = targetServerId ?? serverId;
          const destinationWorkspaceId = owner.resolveWorkspace({
            serverId: destinationServerId,
            workspaceId,
          });
          if (!destinationWorkspaceId)
            throw new Error("Workspace is unavailable on the requested host.");
          const created = owner.createBrowser({
            serverId: destinationServerId,
            workspaceId: destinationWorkspaceId,
            initialUrl: url,
          });
          const open = ({ browserId }: { browserId: string }) =>
            owner.openWorkspace({
              serverId: destinationServerId,
              workspaceId: destinationWorkspaceId,
              target: { kind: "browser", browserId },
            });
          if (created instanceof Promise) {
            void created.then(open).catch((error: unknown) => {
              console.error("[plugin-navigation] openBrowser failed", { url, error });
            });
            return;
          }
          open(created);
        }
      : undefined,
  };
}
