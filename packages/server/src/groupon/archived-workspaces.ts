// Added for Groupon Desk (fork of Paseo, Apache-2.0): list, delete and purge archived workspace records, for the MCP tools that clean any host.

/**
 * Archiving keeps a workspace's record in `workspaces.json` for good, and a Paseo worktree whose
 * removal failed at archive time stays on disk with it. These are the clean-up operations behind
 * the MCP tools `list_workspaces { includeArchived }`, `delete_workspace` and
 * `purge_archived_workspaces`, and behind the groupon-desk RPCs that run them on another host.
 *
 * Constraints:
 * - Only an archived record is deleted; an active one must be archived first, so its agents and
 *   terminals are torn down by archiving, never here.
 * - A directory is removed only when the record is a worktree workspace, the directory still
 *   exists, it lies under Paseo's worktrees root, and no active workspace record still uses it.
 *   A local checkout or a plain directory is a person's own: its record goes, the directory stays.
 * - The directory goes first and the record after it: a failed removal keeps the record, so the
 *   worktree is never left on disk with nothing that points at it.
 */

import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { PersistedWorkspaceRecord } from "../server/workspace-registry.js";
import { createRealpathAwarePathMatcher } from "../utils/path.js";
import { deletePaseoWorktree, isPaseoOwnedWorktreeCwd } from "../utils/worktree.js";

export const ARCHIVED_WORKSPACES_RPC = {
  list: "groupon-desk.archived-workspaces.list",
  delete: "groupon-desk.archived-workspaces.delete",
  purge: "groupon-desk.archived-workspaces.purge",
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ArchivedWorkspaceSummary {
  workspaceId: string;
  projectId: string;
  title: string;
  cwd: string;
  isolation: "local" | "worktree";
  archivedAt: string;
  directoryExists: boolean;
}

/** Why a deletion leaves the directory on disk; null when it removes it. */
export type DirectoryKeptReason =
  | "missing"
  | "local_workspace"
  | "not_paseo_worktree"
  | "used_by_active_workspace";

export interface PlannedWorkspaceDeletion extends ArchivedWorkspaceSummary {
  directory: string;
  removesDirectory: boolean;
  directoryKeptReason: DirectoryKeptReason | null;
}

export interface DeletedWorkspace extends PlannedWorkspaceDeletion {
  removedRecord: true;
}

export interface PurgeArchivedWorkspacesInput {
  olderThanDays: number;
  projectId?: string;
  apply?: boolean;
}

export interface PurgeArchivedWorkspacesResult {
  apply: boolean;
  olderThanDays: number;
  projectId: string | null;
  /** Dry run: what `apply: true` would delete. Applied: what was deleted. */
  workspaces: PlannedWorkspaceDeletion[];
  failed: Array<{ workspaceId: string; error: string }>;
}

export interface ArchivedWorkspaceDeps {
  listWorkspaces: () => Promise<PersistedWorkspaceRecord[]>;
  removeWorkspaceRecord: (workspaceId: string) => Promise<void>;
  paseoHome?: string;
  worktreesRoot?: string;
  /** Called after a worktree directory is removed, to drop cached git state for it. */
  onWorktreeRemoved?: (path: string) => void;
  directoryExists?: (path: string) => boolean;
  now?: () => Date;
}

export class ArchivedWorkspaceRefusedError extends Error {
  constructor(
    readonly code: "not_found" | "not_archived",
    message: string,
  ) {
    super(message);
    this.name = "ArchivedWorkspaceRefusedError";
  }
}

function isolationOf(record: PersistedWorkspaceRecord): "local" | "worktree" {
  return record.kind === "worktree" ? "worktree" : "local";
}

function directoryOf(record: PersistedWorkspaceRecord): string {
  return resolve(record.worktreeRoot ?? record.cwd);
}

function summaryOf(
  record: PersistedWorkspaceRecord & { archivedAt: string },
  directoryExists: (path: string) => boolean,
): ArchivedWorkspaceSummary {
  return {
    workspaceId: record.workspaceId,
    projectId: record.projectId,
    title: record.title?.trim() || record.displayName,
    cwd: record.cwd,
    isolation: isolationOf(record),
    archivedAt: record.archivedAt,
    directoryExists: directoryExists(directoryOf(record)),
  };
}

function isArchived(
  record: PersistedWorkspaceRecord,
): record is PersistedWorkspaceRecord & { archivedAt: string } {
  return Boolean(record.archivedAt);
}

/** Every archived record, newest archive first. */
export async function listArchivedWorkspaces(
  deps: Pick<ArchivedWorkspaceDeps, "listWorkspaces" | "directoryExists">,
): Promise<ArchivedWorkspaceSummary[]> {
  const directoryExists = deps.directoryExists ?? existsSync;
  return (await deps.listWorkspaces())
    .filter(isArchived)
    .map((record) => summaryOf(record, directoryExists))
    .sort((left, right) => right.archivedAt.localeCompare(left.archivedAt));
}

async function planDeletion(
  deps: ArchivedWorkspaceDeps,
  record: PersistedWorkspaceRecord & { archivedAt: string },
  records: PersistedWorkspaceRecord[],
): Promise<PlannedWorkspaceDeletion & { worktree: OwnedWorktree | null }> {
  const directoryExists = deps.directoryExists ?? existsSync;
  const summary = summaryOf(record, directoryExists);
  const directory = directoryOf(record);
  const keep = (reason: DirectoryKeptReason) => ({
    ...summary,
    directory,
    removesDirectory: false,
    directoryKeptReason: reason,
    worktree: null,
  });
  if (record.kind !== "worktree") return keep("local_workspace");
  if (!summary.directoryExists) return keep("missing");
  const ownership = await isPaseoOwnedWorktreeCwd(directory, {
    paseoHome: deps.paseoHome,
    worktreesRoot: deps.worktreesRoot,
  });
  if (!ownership.allowed || !ownership.worktreePath) return keep("not_paseo_worktree");
  const matchesDirectory = createRealpathAwarePathMatcher(ownership.worktreePath);
  const usedByActive = records.some(
    (other) =>
      other.workspaceId !== record.workspaceId &&
      !other.archivedAt &&
      matchesDirectory(directoryOf(other)),
  );
  if (usedByActive) return keep("used_by_active_workspace");
  return {
    ...summary,
    directory: ownership.worktreePath,
    removesDirectory: true,
    directoryKeptReason: null,
    worktree: {
      path: ownership.worktreePath,
      worktreesRoot: ownership.worktreeRoot ?? null,
      repoRoot: record.mainRepoRoot ?? ownership.repoRoot ?? null,
    },
  };
}

interface OwnedWorktree {
  path: string;
  worktreesRoot: string | null;
  repoRoot: string | null;
}

async function executeDeletion(
  deps: ArchivedWorkspaceDeps,
  plan: PlannedWorkspaceDeletion & { worktree: OwnedWorktree | null },
): Promise<DeletedWorkspace> {
  const { worktree, ...planned } = plan;
  if (worktree) {
    // The same removal archiving does: `git worktree remove --force`, the directory, `git worktree prune`.
    // Teardown commands already ran when the workspace was archived.
    await deletePaseoWorktree({
      cwd: worktree.repoRoot,
      worktreePath: worktree.path,
      teardownCwds: [],
      worktreesRoot: worktree.worktreesRoot ?? undefined,
      paseoHome: deps.paseoHome,
      worktreesBaseRoot: deps.worktreesRoot,
    });
    deps.onWorktreeRemoved?.(worktree.path);
  }
  await deps.removeWorkspaceRecord(plan.workspaceId);
  return { ...planned, removedRecord: true };
}

/** Deletes one archived workspace record and, when it is safe, its Paseo worktree. */
export async function deleteArchivedWorkspace(
  deps: ArchivedWorkspaceDeps,
  workspaceId: string,
): Promise<DeletedWorkspace> {
  const records = await deps.listWorkspaces();
  const record = records.find((candidate) => candidate.workspaceId === workspaceId);
  if (!record) {
    throw new ArchivedWorkspaceRefusedError("not_found", `Workspace not found: ${workspaceId}`);
  }
  if (!isArchived(record)) {
    throw new ArchivedWorkspaceRefusedError(
      "not_archived",
      `Workspace ${workspaceId} is not archived; archive it first with archive_workspace`,
    );
  }
  return executeDeletion(deps, await planDeletion(deps, record, records));
}

/** Every archived record older than `olderThanDays` (of one project when given): planned, or deleted with `apply`. */
export async function purgeArchivedWorkspaces(
  deps: ArchivedWorkspaceDeps,
  input: PurgeArchivedWorkspacesInput,
): Promise<PurgeArchivedWorkspacesResult> {
  if (!Number.isFinite(input.olderThanDays) || input.olderThanDays < 0) {
    throw new Error("olderThanDays must be a number of days, 0 or more");
  }
  const apply = input.apply === true;
  const cutoff = (deps.now?.() ?? new Date()).getTime() - input.olderThanDays * DAY_MS;
  const records = await deps.listWorkspaces();
  const candidates = records
    .filter(isArchived)
    .filter((record) => !input.projectId || record.projectId === input.projectId)
    .filter((record) => Date.parse(record.archivedAt) <= cutoff)
    .sort((left, right) => left.archivedAt.localeCompare(right.archivedAt));
  const workspaces: PlannedWorkspaceDeletion[] = [];
  const failed: PurgeArchivedWorkspacesResult["failed"] = [];
  for (const record of candidates) {
    try {
      const plan = await planDeletion(deps, record, records);
      if (apply) {
        workspaces.push(await executeDeletion(deps, plan));
      } else {
        const { worktree: _worktree, ...planned } = plan;
        workspaces.push(planned);
      }
    } catch (error) {
      failed.push({
        workspaceId: record.workspaceId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return {
    apply,
    olderThanDays: input.olderThanDays,
    projectId: input.projectId ?? null,
    workspaces,
    failed,
  };
}

/** Reads the purge input of the groupon-desk RPC. */
export function purgeInputOf(input: unknown): PurgeArchivedWorkspacesInput {
  const value = (input ?? {}) as Record<string, unknown>;
  if (typeof value.olderThanDays !== "number") throw new Error("olderThanDays is required");
  if (value.projectId !== undefined && typeof value.projectId !== "string")
    throw new Error("projectId must be a string");
  return {
    olderThanDays: value.olderThanDays,
    ...(value.projectId ? { projectId: value.projectId } : {}),
    apply: value.apply === true,
  };
}
