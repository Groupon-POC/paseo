// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests for deleting and purging archived workspace records.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import type { PersistedWorkspaceRecord } from "../server/workspace-registry.js";
import { createWorktree } from "../utils/worktree.js";
import {
  ArchivedWorkspaceRefusedError,
  deleteArchivedWorkspace,
  listArchivedWorkspaces,
  purgeArchivedWorkspaces,
  type ArchivedWorkspaceDeps,
} from "./archived-workspaces.js";

const tempDirectories: string[] = [];

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: "pipe" }).trim();
}

interface Host {
  root: string;
  repoDir: string;
  paseoHome: string;
  worktreesRoot: string;
}

function host(): Host {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "archived-workspaces-")));
  tempDirectories.push(root);
  const repoDir = join(root, "repo");
  mkdirSync(repoDir);
  git(repoDir, "init", "-b", "main");
  git(repoDir, "config", "user.email", "test@example.com");
  git(repoDir, "config", "user.name", "Desk Test");
  writeFileSync(join(repoDir, "README.md"), "initial\n");
  git(repoDir, "add", ".");
  git(repoDir, "-c", "commit.gpgsign=false", "commit", "-m", "initial");
  return {
    root,
    repoDir,
    paseoHome: join(root, "paseo-home"),
    worktreesRoot: join(root, "worktrees"),
  };
}

async function paseoWorktree(at: Host, slug: string): Promise<string> {
  const created = await createWorktree({
    cwd: at.repoDir,
    worktreeSlug: slug,
    source: { kind: "branch-off", baseBranch: "main", branchName: slug },
    runSetup: false,
    paseoHome: at.paseoHome,
    worktreesRoot: at.worktreesRoot,
  });
  return created.worktreePath;
}

function record(overrides: Partial<PersistedWorkspaceRecord>): PersistedWorkspaceRecord {
  return {
    workspaceId: "wks_1",
    projectId: "p1",
    cwd: "/nowhere/one",
    kind: "worktree",
    displayName: "one",
    title: null,
    branch: "one",
    worktreeRoot: null,
    baseBranch: null,
    isPaseoOwnedWorktree: true,
    mainRepoRoot: null,
    createdAt: "2026-11-01T08:00:00.000Z",
    updatedAt: "2026-11-01T08:00:00.000Z",
    archivedAt: "2026-11-02T08:00:00.000Z",
    autoArchivedChangeRequestUrl: null,
    pinnedAt: null,
    background: false,
    ...overrides,
  };
}

function store(
  at: Host,
  records: PersistedWorkspaceRecord[],
): ArchivedWorkspaceDeps & { records: PersistedWorkspaceRecord[] } {
  const state = { records: [...records] };
  return {
    get records() {
      return state.records;
    },
    listWorkspaces: async () => state.records,
    removeWorkspaceRecord: async (workspaceId) => {
      state.records = state.records.filter((entry) => entry.workspaceId !== workspaceId);
    },
    paseoHome: at.paseoHome,
    worktreesRoot: at.worktreesRoot,
    now: () => new Date("2026-12-07T12:00:00.000Z"),
  };
}

describe("listing archived workspaces", () => {
  test("lists only archived records, newest first, with whether the directory exists", async () => {
    const at = host();
    const worktree = await paseoWorktree(at, "kept");
    const listed = await listArchivedWorkspaces(
      store(at, [
        record({ workspaceId: "active", archivedAt: null }),
        record({
          workspaceId: "old",
          cwd: "/gone",
          kind: "directory",
          archivedAt: "2026-10-01T00:00:00.000Z",
        }),
        record({
          workspaceId: "new",
          cwd: worktree,
          worktreeRoot: worktree,
          title: "Kept",
          archivedAt: "2026-12-01T00:00:00.000Z",
        }),
      ]),
    );
    expect(listed).toEqual([
      {
        workspaceId: "new",
        projectId: "p1",
        title: "Kept",
        cwd: worktree,
        isolation: "worktree",
        archivedAt: "2026-12-01T00:00:00.000Z",
        directoryExists: true,
      },
      {
        workspaceId: "old",
        projectId: "p1",
        title: "one",
        cwd: "/gone",
        isolation: "local",
        archivedAt: "2026-10-01T00:00:00.000Z",
        directoryExists: false,
      },
    ]);
  });
});

describe("deleting one archived workspace", () => {
  test("removes the record and its Paseo worktree the way archiving does", async () => {
    const at = host();
    const worktree = await paseoWorktree(at, "leftover");
    const deps = store(at, [
      record({
        workspaceId: "wks_a",
        cwd: worktree,
        worktreeRoot: worktree,
        mainRepoRoot: at.repoDir,
      }),
    ]);

    const deleted = await deleteArchivedWorkspace(deps, "wks_a");

    expect(deleted).toMatchObject({
      workspaceId: "wks_a",
      removedRecord: true,
      removesDirectory: true,
      directoryKeptReason: null,
      directory: worktree,
    });
    expect(existsSync(worktree)).toBe(false);
    expect(git(at.repoDir, "worktree", "list", "--porcelain")).not.toContain(worktree);
    expect(deps.records).toEqual([]);
  });

  test("refuses a workspace that is not archived and keeps it", async () => {
    const at = host();
    const worktree = await paseoWorktree(at, "live");
    const deps = store(at, [
      record({ workspaceId: "wks_live", cwd: worktree, worktreeRoot: worktree, archivedAt: null }),
    ]);

    await expect(deleteArchivedWorkspace(deps, "wks_live")).rejects.toEqual(
      new ArchivedWorkspaceRefusedError(
        "not_archived",
        "Workspace wks_live is not archived; archive it first with archive_workspace",
      ),
    );
    expect(existsSync(worktree)).toBe(true);
    expect(deps.records).toHaveLength(1);
  });

  test("refuses an unknown workspace", async () => {
    const at = host();
    await expect(deleteArchivedWorkspace(store(at, []), "wks_missing")).rejects.toMatchObject({
      code: "not_found",
    });
  });

  test("deletes a local workspace's record and never touches its directory", async () => {
    const at = host();
    const deps = store(at, [
      record({ workspaceId: "wks_local", cwd: at.repoDir, kind: "local_checkout" }),
    ]);

    const deleted = await deleteArchivedWorkspace(deps, "wks_local");

    expect(deleted).toMatchObject({
      removedRecord: true,
      removesDirectory: false,
      directoryKeptReason: "local_workspace",
    });
    expect(existsSync(join(at.repoDir, "README.md"))).toBe(true);
    expect(deps.records).toEqual([]);
  });

  test("keeps a worktree directory outside Paseo's worktrees root", async () => {
    const at = host();
    const foreign = join(at.root, "foreign");
    git(at.repoDir, "worktree", "add", "-b", "foreign", foreign);
    const deps = store(at, [record({ workspaceId: "wks_f", cwd: foreign, worktreeRoot: foreign })]);

    const deleted = await deleteArchivedWorkspace(deps, "wks_f");

    expect(deleted.directoryKeptReason).toBe("not_paseo_worktree");
    expect(existsSync(foreign)).toBe(true);
    expect(deps.records).toEqual([]);
  });

  test("keeps a worktree an active workspace still uses", async () => {
    const at = host();
    const worktree = await paseoWorktree(at, "shared");
    const deps = store(at, [
      record({ workspaceId: "wks_old", cwd: worktree, worktreeRoot: worktree }),
      record({ workspaceId: "wks_new", cwd: worktree, worktreeRoot: worktree, archivedAt: null }),
    ]);

    const deleted = await deleteArchivedWorkspace(deps, "wks_old");

    expect(deleted.directoryKeptReason).toBe("used_by_active_workspace");
    expect(existsSync(worktree)).toBe(true);
    expect(deps.records.map((entry) => entry.workspaceId)).toEqual(["wks_new"]);
  });

  test("deletes the record of a worktree already gone from disk", async () => {
    const at = host();
    const deps = store(at, [
      record({ workspaceId: "wks_gone", cwd: join(at.worktreesRoot, "x", "gone") }),
    ]);
    const deleted = await deleteArchivedWorkspace(deps, "wks_gone");
    expect(deleted).toMatchObject({ removesDirectory: false, directoryKeptReason: "missing" });
    expect(deps.records).toEqual([]);
  });
});

describe("purging archived workspaces", () => {
  function purgeStore(at: Host, worktree: string) {
    return store(at, [
      record({
        workspaceId: "old_p1",
        cwd: worktree,
        worktreeRoot: worktree,
        mainRepoRoot: at.repoDir,
        archivedAt: "2026-10-01T00:00:00.000Z",
      }),
      record({
        workspaceId: "old_p2",
        projectId: "p2",
        cwd: "/nowhere/p2",
        kind: "directory",
        archivedAt: "2026-10-02T00:00:00.000Z",
      }),
      record({ workspaceId: "recent_p1", archivedAt: "2026-12-06T00:00:00.000Z" }),
      record({ workspaceId: "active_p1", archivedAt: null }),
    ]);
  }

  test("is a dry run by default: plans the old archived records and deletes nothing", async () => {
    const at = host();
    const worktree = await paseoWorktree(at, "purge-dry");
    const deps = purgeStore(at, worktree);

    const result = await purgeArchivedWorkspaces(deps, { olderThanDays: 30 });

    expect(result.apply).toBe(false);
    expect(result.failed).toEqual([]);
    expect(
      result.workspaces.map((entry) => [
        entry.workspaceId,
        entry.removesDirectory,
        entry.directoryKeptReason,
      ]),
    ).toEqual([
      ["old_p1", true, null],
      ["old_p2", false, "local_workspace"],
    ]);
    expect(existsSync(worktree)).toBe(true);
    expect(deps.records).toHaveLength(4);
  });

  test("with apply deletes the old archived records of one project only", async () => {
    const at = host();
    const worktree = await paseoWorktree(at, "purge-apply");
    const deps = purgeStore(at, worktree);

    const result = await purgeArchivedWorkspaces(deps, {
      olderThanDays: 30,
      projectId: "p1",
      apply: true,
    });

    expect(result.workspaces.map((entry) => entry.workspaceId)).toEqual(["old_p1"]);
    expect(existsSync(worktree)).toBe(false);
    expect(deps.records.map((entry) => entry.workspaceId)).toEqual([
      "old_p2",
      "recent_p1",
      "active_p1",
    ]);
  });

  test("refuses a negative age", async () => {
    const at = host();
    await expect(purgeArchivedWorkspaces(store(at, []), { olderThanDays: -1 })).rejects.toThrow(
      "olderThanDays must be a number of days, 0 or more",
    );
  });
});
