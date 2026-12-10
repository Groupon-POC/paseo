// Added for Groupon Desk (fork of Paseo, Apache-2.0): a workspace or project on a host the window cannot reach leaves the window and is archived on the hub.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { getHostRuntimeStore } from "@/runtime/host-runtime";
import {
  normalizeProjectDescriptor,
  useSessionStore,
  type WorkspaceDescriptor,
} from "@/stores/session-store";
import { seedSessionHosts } from "@/test/seed-session";
import type { HubOverview, HubWorkspace } from "./hub";
import type { HubMachineView } from "./hub-sync";

const hub = vi.hoisted(() => ({
  fetchOverview: vi.fn<() => Promise<HubOverview>>(),
  archiveHubWorkspace: vi.fn<(id: string) => Promise<unknown>>(),
}));
vi.mock("./hub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./hub")>()),
  fetchOverview: hub.fetchOverview,
  archiveHubWorkspace: hub.archiveHubWorkspace,
}));

const { useGrouponStore } = await import("./session");
const { useHubMachinesStore } = await import("./hub-sync");
const { archiveUnreachedOnHub, hubWorkspacesToArchive, isHostReachable, removeProjectUnreached } =
  await import("./unreachable-host");

const SERVER_ID = "factory-01";

function hubWorkspace(overrides: Partial<HubWorkspace>): HubWorkspace {
  return {
    id: "w-hub",
    machine: "mac-factory",
    repositoryId: "r1",
    branch: "constant-refactoring",
    targetBranch: "staging",
    ticketKey: null,
    name: "Constant refactoring",
    path: "/home/tomas/ed/constant-refactoring",
    state: "ready",
    status: "unread",
    pinnedAt: null,
    prUrl: null,
    diffAdded: null,
    diffRemoved: null,
    archivedAt: null,
    updatedAt: "2026-12-08T14:00:00Z",
    origin: "daemon",
    daemonServerId: SERVER_ID,
    daemonWorkspaceId: "pw-1",
    ...overrides,
  };
}

function overview(workspaces: HubWorkspace[]): HubOverview {
  return { repositories: [], workspaces, chats: [], machines: [] };
}

function workspace(id: string, projectId: string): WorkspaceDescriptor {
  return {
    createdAt: null,
    lastUserMessageAt: null,
    id,
    projectId,
    projectDisplayName: projectId,
    projectRootPath: `/home/tomas/${projectId}`,
    workspaceDirectory: `/home/tomas/${projectId}/${id}`,
    projectKind: "git",
    workspaceKind: "worktree",
    name: id,
    status: "attention",
    archivingAt: null,
    statusEnteredAt: null,
    diffStat: null,
    scripts: [],
  };
}

const NO_MACHINES: HubMachineView[] = [];

describe("hubWorkspacesToArchive", () => {
  it("names the hub row each unreached workspace mirrors, once", () => {
    const ids = hubWorkspacesToArchive({
      overview: overview([
        hubWorkspace({ id: "w-1" }),
        hubWorkspace({ id: "w-2", daemonWorkspaceId: "pw-2" }),
      ]),
      machines: NO_MACHINES,
      workspaces: [
        { serverId: SERVER_ID, workspaceId: "pw-1", workspaceDirectory: null },
        { serverId: SERVER_ID, workspaceId: "pw-1", workspaceDirectory: null },
        { serverId: SERVER_ID, workspaceId: "pw-2", workspaceDirectory: null },
      ],
    });
    expect(ids).toEqual(["w-1", "w-2"]);
  });

  it("skips a workspace the hub does not know, one already archived and one already archiving", () => {
    const ids = hubWorkspacesToArchive({
      overview: overview([
        hubWorkspace({ id: "w-archived", state: "archived" }),
        hubWorkspace({ id: "w-archiving", daemonWorkspaceId: "pw-2", state: "archiving" }),
      ]),
      machines: NO_MACHINES,
      workspaces: [
        { serverId: SERVER_ID, workspaceId: "pw-1", workspaceDirectory: null },
        { serverId: SERVER_ID, workspaceId: "pw-2", workspaceDirectory: null },
        { serverId: SERVER_ID, workspaceId: "pw-unknown", workspaceDirectory: "/nowhere" },
      ],
    });
    expect(ids).toEqual([]);
  });
});

describe("archiveUnreachedOnHub", () => {
  beforeEach(() => {
    hub.fetchOverview.mockReset();
    hub.archiveHubWorkspace.mockReset();
    useGrouponStore.setState({ status: "ready" });
    useHubMachinesStore.setState({ machines: [] });
  });

  afterEach(() => {
    useGrouponStore.setState({ status: "loading" });
  });

  it("archives on the hub each workspace it still knows", async () => {
    hub.fetchOverview.mockResolvedValue(overview([hubWorkspace({ id: "w-1" })]));
    hub.archiveHubWorkspace.mockResolvedValue({});
    await archiveUnreachedOnHub([
      { serverId: SERVER_ID, workspaceId: "pw-1", workspaceDirectory: null },
    ]);
    expect(hub.archiveHubWorkspace).toHaveBeenCalledWith("w-1");
  });

  it("never throws when the hub cannot be read or refuses", async () => {
    hub.fetchOverview.mockRejectedValueOnce(new Error("offline"));
    await expect(
      archiveUnreachedOnHub([
        { serverId: SERVER_ID, workspaceId: "pw-1", workspaceDirectory: null },
      ]),
    ).resolves.toBeUndefined();

    hub.fetchOverview.mockResolvedValue(overview([hubWorkspace({ id: "w-1" })]));
    hub.archiveHubWorkspace.mockRejectedValue(new Error("failed precondition"));
    await expect(
      archiveUnreachedOnHub([
        { serverId: SERVER_ID, workspaceId: "pw-1", workspaceDirectory: null },
      ]),
    ).resolves.toBeUndefined();
  });

  it("asks nothing of the hub before the person is signed in", async () => {
    useGrouponStore.setState({ status: "loading" });
    await archiveUnreachedOnHub([
      { serverId: SERVER_ID, workspaceId: "pw-1", workspaceDirectory: null },
    ]);
    expect(hub.fetchOverview).not.toHaveBeenCalled();
  });
});

describe("a project on a host the window cannot reach", () => {
  beforeEach(() => {
    hub.fetchOverview.mockReset();
    hub.archiveHubWorkspace.mockReset();
    seedSessionHosts([SERVER_ID]);
    useSessionStore.getState().initializeSession(SERVER_ID, {} as DaemonClient);
    useGrouponStore.setState({ status: "ready" });
    useHubMachinesStore.setState({ machines: [] });
  });

  afterEach(() => {
    seedSessionHosts([]);
    useSessionStore.setState((state) => ({ ...state, sessions: {} }));
    useGrouponStore.setState({ status: "loading" });
  });

  it("is not reachable: no connection is online", () => {
    expect(isHostReachable(SERVER_ID)).toBe(false);
  });

  it("leaves the window with its workspaces, which the hub archives", async () => {
    for (const projectId of ["engineering", "other"]) {
      getHostRuntimeStore().acceptProjectSnapshot(
        SERVER_ID,
        normalizeProjectDescriptor({
          projectId,
          projectDisplayName: projectId,
          projectRootPath: `/home/tomas/${projectId}`,
          projectKind: "git",
        }),
      );
    }
    getHostRuntimeStore().acceptWorkspaceSnapshots(SERVER_ID, [
      workspace("pw-1", "engineering"),
      workspace("pw-2", "engineering"),
      workspace("pw-3", "other"),
    ]);
    hub.fetchOverview.mockResolvedValue(
      overview([
        hubWorkspace({ id: "w-1" }),
        hubWorkspace({ id: "w-2", daemonWorkspaceId: "pw-2" }),
      ]),
    );
    hub.archiveHubWorkspace.mockResolvedValue({});

    await removeProjectUnreached({ serverId: SERVER_ID, projectId: "engineering" });

    const session = useSessionStore.getState().sessions[SERVER_ID];
    expect([...(session?.workspaces.keys() ?? [])]).toEqual(["pw-3"]);
    expect([...(session?.projects.keys() ?? [])]).toEqual(["other"]);
    expect(hub.archiveHubWorkspace.mock.calls.map(([id]) => id)).toEqual(["w-1", "w-2"]);
  });
});
