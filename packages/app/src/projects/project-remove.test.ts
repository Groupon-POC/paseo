// Changed for Groupon Desk (fork of Paseo, Apache-2.0): a project on a host the window cannot reach, or whose daemon is silent, leaves the window instead of failing.
import { describe, expect, it, vi } from "vitest";
import {
  getProjectRemoveReadiness,
  removeProjectFromHosts,
  type ProjectRemoveProject,
} from "./project-remove";

const project: ProjectRemoveProject = {
  hosts: [
    { serverId: "host-a", projectId: "prj_host_a" },
    { serverId: "host-b", projectId: "prj_host_b" },
  ],
};

function createProjectRemoveClient() {
  const removedProjectKeys: string[] = [];
  return {
    removedProjectKeys,
    client: {
      async removeProject(projectKey: string): Promise<{ removedWorkspaceIds: string[] }> {
        removedProjectKeys.push(projectKey);
        return { removedWorkspaceIds: [] };
      },
    },
  };
}

describe("project remove policy", () => {
  it("requires every host to support project removal", () => {
    const readiness = getProjectRemoveReadiness({
      project,
      supportsProjectRemove: (serverId) => serverId === "host-a",
    });

    expect(readiness).toEqual({
      kind: "needs_host_update",
      serverIds: ["host-b"],
    });
  });

  it("removes the project from every participating host", async () => {
    const hostA = createProjectRemoveClient();
    const hostB = createProjectRemoveClient();
    const readiness = getProjectRemoveReadiness({
      project,
      supportsProjectRemove: () => true,
    });

    expect(readiness).toEqual({
      kind: "ready",
      targets: [
        { serverId: "host-a", projectId: "prj_host_a" },
        { serverId: "host-b", projectId: "prj_host_b" },
      ],
    });

    const removeLocally = vi.fn(async () => {});
    const outcome = await removeProjectFromHosts({
      targets: readiness.kind === "ready" ? readiness.targets : [],
      getClient: (serverId) => {
        if (serverId === "host-a") return hostA.client;
        if (serverId === "host-b") return hostB.client;
        return null;
      },
      removeLocally,
    });

    expect(outcome).toEqual({ kind: "removed", serverIds: ["host-a", "host-b"] });
    expect(hostA.removedProjectKeys).toEqual(["prj_host_a"]);
    expect(hostB.removedProjectKeys).toEqual(["prj_host_b"]);
    expect(removeLocally).not.toHaveBeenCalled();
  });

  it("removes the project locally on a host without a client, and asks the others", async () => {
    const hostA = createProjectRemoveClient();
    const removeLocally = vi.fn(async () => {});

    const outcome = await removeProjectFromHosts({
      targets: [
        { serverId: "host-a", projectId: "prj_host_a" },
        { serverId: "host-b", projectId: "prj_host_b" },
      ],
      getClient: (serverId) => (serverId === "host-a" ? hostA.client : null),
      removeLocally,
    });

    expect(outcome).toEqual({ kind: "removed", serverIds: ["host-a", "host-b"] });
    expect(hostA.removedProjectKeys).toEqual(["prj_host_a"]);
    expect(removeLocally).toHaveBeenCalledWith({ serverId: "host-b", projectId: "prj_host_b" });
  });

  it("does not wait on a daemon that does not answer: the project is removed locally", async () => {
    vi.useFakeTimers();
    try {
      const removeLocally = vi.fn(async () => {});
      const silent = {
        removeProject: () => new Promise<{ removedWorkspaceIds: string[] }>(() => {}),
      };

      const removal = removeProjectFromHosts({
        targets: [{ serverId: "host-a", projectId: "prj_host_a" }],
        getClient: () => silent,
        removeLocally,
        deadlineMs: 15_000,
      });
      await vi.advanceTimersByTimeAsync(15_000);

      await expect(removal).resolves.toEqual({ kind: "removed", serverIds: ["host-a"] });
      expect(removeLocally).toHaveBeenCalledWith({ serverId: "host-a", projectId: "prj_host_a" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("fails the host whose daemon refuses, and removes nothing locally there", async () => {
    const removeLocally = vi.fn(async () => {});
    const refusing = {
      removeProject: async (): Promise<{ removedWorkspaceIds: string[] }> => {
        throw new Error("removeProject rejected");
      },
    };

    const outcome = await removeProjectFromHosts({
      targets: [{ serverId: "host-a", projectId: "prj_host_a" }],
      getClient: () => refusing,
      removeLocally,
    });

    expect(outcome).toEqual({ kind: "failed", serverIds: ["host-a"] });
    expect(removeLocally).not.toHaveBeenCalled();
  });

  it("does not ask a host the window cannot reach whether it supports removal", () => {
    const readiness = getProjectRemoveReadiness({
      project,
      supportsProjectRemove: (serverId) => serverId === "host-a",
      isReachable: (serverId) => serverId === "host-a",
    });

    expect(readiness).toEqual({
      kind: "ready",
      targets: [
        { serverId: "host-a", projectId: "prj_host_a" },
        { serverId: "host-b", projectId: "prj_host_b" },
      ],
    });
  });
});
