// Changed for Groupon Desk (fork of Paseo, Apache-2.0): a project on a host the window cannot reach, or whose daemon does not answer, leaves the window at once instead of failing as disconnected (`groupon/unreachable-host.ts`).
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { useSessionStore } from "@/stores/session-store";
import { selectHostFeature } from "@/runtime/host-features";
import { awaitDaemonAnswer, DAEMON_ANSWER_DEADLINE_MS } from "@/groupon/daemon-answer";

interface ProjectRemoveHost {
  serverId: string;
  projectId: string;
}

export interface ProjectRemoveProject {
  hosts: readonly ProjectRemoveHost[];
}

export interface ProjectRemoveTarget {
  serverId: string;
  projectId: string;
}

export type ProjectRemoveReadiness =
  | { kind: "ready"; targets: ProjectRemoveTarget[] }
  | { kind: "needs_host_update"; serverIds: string[] };

export type ProjectRemoveOutcome =
  | { kind: "removed"; serverIds: string[] }
  | { kind: "failed"; serverIds: string[] };

type ProjectRemoveClient = Pick<DaemonClient, "removeProject">;

/**
 * Every host must support project removal, except one the window cannot reach: it is never asked,
 * and its features may be unknown (`isReachable` absent: every host is asked).
 */
export function getProjectRemoveReadiness(input: {
  project: ProjectRemoveProject;
  supportsProjectRemove: (serverId: string) => boolean;
  isReachable?: (serverId: string) => boolean;
}): ProjectRemoveReadiness {
  const unsupportedServerIds: string[] = [];
  const targets: ProjectRemoveTarget[] = [];

  for (const host of input.project.hosts) {
    const asked = input.isReachable?.(host.serverId) ?? true;
    if (asked && !input.supportsProjectRemove(host.serverId)) {
      unsupportedServerIds.push(host.serverId);
      continue;
    }
    targets.push({
      serverId: host.serverId,
      projectId: host.projectId,
    });
  }

  if (unsupportedServerIds.length > 0) {
    return { kind: "needs_host_update", serverIds: unsupportedServerIds };
  }

  return { kind: "ready", targets };
}

export function getCurrentProjectRemoveReadiness(
  project: ProjectRemoveProject,
  isReachable?: (serverId: string) => boolean,
): ProjectRemoveReadiness {
  const sessionState = useSessionStore.getState();
  return getProjectRemoveReadiness({
    project,
    supportsProjectRemove: (serverId) => selectHostFeature(sessionState, serverId, "projectRemove"),
    isReachable,
  });
}

/**
 * Removes the project from every host. A host without a client (the window is not connected to it)
 * is never asked, and a daemon silent past the deadline is not waited on: `removeLocally` takes the
 * project out of the window and archives its workspaces on the hub. A daemon's error fails its host.
 */
export async function removeProjectFromHosts(input: {
  targets: readonly ProjectRemoveTarget[];
  getClient: (serverId: string) => ProjectRemoveClient | null;
  removeLocally: (target: ProjectRemoveTarget) => Promise<void>;
  deadlineMs?: number;
}): Promise<ProjectRemoveOutcome> {
  const results = await Promise.allSettled(
    input.targets.map(async (target) => {
      const client = input.getClient(target.serverId);
      if (!client) {
        await input.removeLocally(target);
        return;
      }
      const answer = await awaitDaemonAnswer(
        client.removeProject(target.projectId),
        input.deadlineMs ?? DAEMON_ANSWER_DEADLINE_MS,
      );
      if (answer.kind === "silent") await input.removeLocally(target);
    }),
  );
  const failedServerIds = input.targets.flatMap((target, index) =>
    results[index]?.status === "rejected" ? [target.serverId] : [],
  );
  if (failedServerIds.length > 0) {
    return { kind: "failed", serverIds: failedServerIds };
  }
  return { kind: "removed", serverIds: input.targets.map((target) => target.serverId) };
}
