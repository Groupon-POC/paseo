// Changed for Groupon Desk (fork of Paseo, Apache-2.0): a request that fails after the daemon removed the workspace no longer brings its row back; a host the window cannot reach, or a daemon that does not answer, never brings it back either (`groupon/unreachable-host.ts`).
import { getHostRuntimeStore } from "@/runtime/host-runtime";
import {
  clearWorkspaceArchivePending,
  isWorkspaceArchivePending,
  markWorkspaceArchivePending,
} from "@/contexts/session-workspace-upserts";
import { useSessionStore, type WorkspaceDescriptor } from "@/stores/session-store";
import { resolveWorkspaceMapKeyByIdentity } from "@/utils/workspace-identity";
import {
  awaitDaemonAnswer,
  DAEMON_ANSWER_DEADLINE_MS,
  type UnreachedWorkspace,
} from "@/groupon/daemon-answer";

export interface WorkspaceArchiveTarget {
  serverId: string;
  workspaceId: string;
}

interface WorkspaceArchiveClient {
  archiveWorkspace: (workspaceId: string) => Promise<{ error: string | null }>;
}

interface OptimisticWorkspaceArchiveSnapshot {
  workspace: WorkspaceDescriptor | null;
}

export interface WorkspaceArchiveFailure {
  serverId: string;
  workspaceId: string;
  error: unknown;
}

function isWorkspaceArchiveFailure(error: unknown): error is WorkspaceArchiveFailure {
  return (
    typeof error === "object" &&
    error !== null &&
    "serverId" in error &&
    typeof error.serverId === "string" &&
    "workspaceId" in error &&
    typeof error.workspaceId === "string" &&
    "error" in error
  );
}

function hideWorkspaceOptimistically(
  workspace: WorkspaceArchiveTarget,
): OptimisticWorkspaceArchiveSnapshot {
  const workspaces = useSessionStore.getState().sessions[workspace.serverId]?.workspaces;
  const workspaceKey = resolveWorkspaceMapKeyByIdentity({
    workspaces,
    workspaceId: workspace.workspaceId,
  });
  const snapshot = workspaceKey ? (workspaces?.get(workspaceKey) ?? null) : null;
  markWorkspaceArchivePending({
    serverId: workspace.serverId,
    workspaceId: workspace.workspaceId,
  });
  getHostRuntimeStore().removeWorkspaceSnapshot(workspace.serverId, workspace.workspaceId);
  return { workspace: snapshot };
}

function restoreOptimisticallyHiddenWorkspace(input: {
  serverId: string;
  workspaceId: string;
  snapshot: OptimisticWorkspaceArchiveSnapshot;
}): void {
  clearWorkspaceArchivePending({
    serverId: input.serverId,
    workspaceId: input.workspaceId,
  });
  if (input.snapshot.workspace) {
    getHostRuntimeStore().acceptWorkspaceSnapshots(input.serverId, [input.snapshot.workspace]);
  }
}

/**
 * Groupon Desk: what archives on the hub a workspace whose daemon was not reached; the row has left
 * the sidebar by then. Absent, the archive is local only.
 */
export type ArchiveUnreachedWorkspaces = (workspaces: UnreachedWorkspace[]) => Promise<void>;

/** `archived`: the daemon answered. `removed_locally`: it was not reached, so the row left the window alone. */
export type WorkspaceArchiveOutcome = "archived" | "removed_locally";

/**
 * Hides the workspace at once, then asks its daemon. A null client (the host is not connected) or a
 * daemon silent past the deadline keeps the row hidden (the removal is in the window's replica) and
 * hands it to `archiveUnreached`; only an error within the deadline brings it back.
 */
export async function archiveWorkspaceOptimistically(input: {
  client: WorkspaceArchiveClient | null;
  workspace: WorkspaceArchiveTarget;
  archiveUnreached?: ArchiveUnreachedWorkspaces;
  deadlineMs?: number;
}): Promise<WorkspaceArchiveOutcome> {
  const snapshot = hideWorkspaceOptimistically(input.workspace);
  const unreached = async (): Promise<WorkspaceArchiveOutcome> => {
    await input.archiveUnreached?.([
      {
        serverId: input.workspace.serverId,
        workspaceId: input.workspace.workspaceId,
        workspaceDirectory: snapshot.workspace?.workspaceDirectory ?? null,
      },
    ]);
    return "removed_locally";
  };
  if (!input.client) return unreached();

  let refusal: Error;
  try {
    const answer = await awaitDaemonAnswer(
      input.client.archiveWorkspace(input.workspace.workspaceId),
      input.deadlineMs ?? DAEMON_ANSWER_DEADLINE_MS,
    );
    if (answer.kind === "silent") {
      // The daemon's remove update cleared pending: the archive happened, whatever the request says.
      if (!isWorkspaceArchivePending(input.workspace)) return "archived";
      return unreached();
    }
    if (!answer.value.error) return "archived";
    refusal = new Error(answer.value.error);
  } catch (error) {
    refusal = error instanceof Error ? error : new Error(String(error));
  }
  if (!isWorkspaceArchivePending(input.workspace)) return "archived";
  restoreOptimisticallyHiddenWorkspace({
    serverId: input.workspace.serverId,
    workspaceId: input.workspace.workspaceId,
    snapshot,
  });
  throw refusal;
}

export async function archiveWorkspacesOptimistically(input: {
  getClient: (serverId: string) => WorkspaceArchiveClient | null;
  workspaces: WorkspaceArchiveTarget[];
  archiveUnreached?: ArchiveUnreachedWorkspaces;
}): Promise<WorkspaceArchiveFailure[]> {
  const results = await Promise.allSettled(
    input.workspaces.map(async (workspace) => {
      try {
        await archiveWorkspaceOptimistically({
          client: input.getClient(workspace.serverId),
          workspace,
          archiveUnreached: input.archiveUnreached,
        });
      } catch (error) {
        throw {
          serverId: workspace.serverId,
          workspaceId: workspace.workspaceId,
          error,
        } satisfies WorkspaceArchiveFailure;
      }
    }),
  );

  return results.flatMap((result) =>
    result.status === "rejected" && isWorkspaceArchiveFailure(result.reason) ? [result.reason] : [],
  );
}
