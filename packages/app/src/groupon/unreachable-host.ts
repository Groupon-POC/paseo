// Added for Groupon Desk (fork of Paseo, Apache-2.0): Archive and Remove project never wait on a daemon the window cannot reach; the row leaves the sidebar at once and the hub archives the workspace.

/**
 * Archive and Remove project used to ask the host's daemon and wait: with the Mac asleep,
 * unreachable, or forgotten by the hub (its seat dismantled), the request waited up to ten minutes
 * or failed, and the row came back, so a person could not remove it by hand.
 *
 * Now a host the window is not connected to is never asked: the row leaves the window's replica at
 * once, and the hub archives the workspace when it still knows it (Core queues the archive for a
 * registered Mac, whose hand runs it when it is back, and archives at once for a Mac it forgot). A
 * connected daemon gets `DAEMON_ANSWER_DEADLINE_MS` (`daemon-answer.ts`) to answer; silence past it
 * is treated the same way, and an error within it is shown.
 */

import { getHostRuntimeStore, isHostRuntimeConnected } from "@/runtime/host-runtime";
import { useSessionStore } from "@/stores/session-store";
import type { UnreachedWorkspace } from "./daemon-answer";
import { archiveHubWorkspace, fetchOverview, type HubOverview } from "./hub";
import { useHubMachinesStore, type HubMachineView } from "./hub-sync";
import { useGrouponStore } from "./session";
import { hubWorkspaceForDaemon } from "./share-model";

/** Whether the window is connected to a host's daemon now: a client, and its connection online. */
export function isHostReachable(serverId: string): boolean {
  const store = getHostRuntimeStore();
  return store.getClient(serverId) !== null && isHostRuntimeConnected(store.getSnapshot(serverId));
}

/**
 * The hub workspaces to archive for workspaces a daemon was not asked about: the live row each one
 * mirrors (`hubWorkspaceForDaemon`), none the hub does not know, and none already archiving (Core
 * refuses a second archive on a registered Mac). Pure.
 */
export function hubWorkspacesToArchive(input: {
  overview: HubOverview;
  machines: readonly HubMachineView[];
  workspaces: readonly UnreachedWorkspace[];
}): string[] {
  const ids = new Set<string>();
  for (const workspace of input.workspaces) {
    const known = input.machines
      .filter((view) => view.serverId === workspace.serverId)
      .map((view) => view.machine.machine);
    const hubWorkspace = hubWorkspaceForDaemon(
      input.overview,
      workspace.serverId,
      workspace.workspaceId,
      workspace.workspaceDirectory,
      known,
    );
    if (hubWorkspace && hubWorkspace.state !== "archiving") ids.add(hubWorkspace.id);
  }
  return [...ids];
}

/**
 * Archive on the hub the workspaces a daemon was not asked about. Never throws: the row has already
 * left the sidebar, and a hub that cannot be read or refuses one leaves that workspace to the hub.
 */
export async function archiveUnreachedOnHub(
  workspaces: readonly UnreachedWorkspace[],
): Promise<void> {
  if (workspaces.length === 0 || useGrouponStore.getState().status !== "ready") return;
  let ids: string[];
  try {
    ids = hubWorkspacesToArchive({
      overview: await fetchOverview(),
      machines: useHubMachinesStore.getState().machines,
      workspaces,
    });
  } catch (error) {
    console.warn(
      "[GrouponUnreachableHost] The hub could not be read to archive a workspace",
      error,
    );
    return;
  }
  // One archive per workspace: Core has no batch archive, and a person removes a handful at most.
  for (const id of ids) {
    try {
      await archiveHubWorkspace(id);
    } catch (error) {
      console.warn("[GrouponUnreachableHost] The hub refused to archive a workspace", error);
    }
  }
}

/**
 * A project on a host the window cannot reach leaves the window: the project and its workspaces
 * leave that host's replica, then those workspaces are archived on the hub.
 */
export async function removeProjectUnreached(target: {
  serverId: string;
  projectId: string;
}): Promise<void> {
  const workspaces = [
    ...(useSessionStore.getState().sessions[target.serverId]?.workspaces.values() ?? []),
  ]
    .filter((workspace) => workspace.projectId === target.projectId)
    .map((workspace) => ({
      serverId: target.serverId,
      workspaceId: workspace.id,
      workspaceDirectory: workspace.workspaceDirectory,
    }));
  getHostRuntimeStore().removeProjectSnapshot(target.serverId, target.projectId);
  await archiveUnreachedOnHub(workspaces);
}
