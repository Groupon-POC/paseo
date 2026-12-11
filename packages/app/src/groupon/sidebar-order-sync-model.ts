// Added for Groupon Desk (fork of Paseo, Apache-2.0): the sidebar's order is the person's, the same in every window, kept in Core's per-person preferences.

/**
 * The person's sidebar order, as one value in Core's per-person preferences
 * (`GET /user/preferences`, `PUT /user/preferences/:key`, Core's `user` service: one row per person
 * and key, read and written only by that person). Every window the person opens, on any Mac or
 * the phone, reads it and adopts what is newer than its own; a drag stamps the window's order and
 * sends it. Per entry the newer stamp wins: the order of the headings, each heading's order of its
 * workspaces (keyed by the heading's key, the workspaces by `<serverId>:<workspaceId>`, the same keys
 * Paseo's local order store holds), and the sort the sidebar shows them in (the stored order is the
 * manual sort's, so a window left on Created would show another order).
 *
 * A workspace the stored order does not name yet (made later, on any computer) is put first by
 * the sidebar, as Paseo does, and the rest keep the order the person set.
 */

import { z } from "zod";
import type { WorkspaceSort } from "@/projects/workspace-structure";

/** The one preference key the sidebar order lives under. */
export const SIDEBAR_ORDER_PREFERENCE_KEY = "groupon_desk.sidebar_order";

/** The stamp an order this device held before it ever synced is sent with: any edit is newer. */
export const SEED_STAMP = new Date(0).toISOString();

/** Paseo's sort for a device that never picked one; only a picked sort is sent before an edit. */
const DEFAULT_SORT: WorkspaceSort = "created";

/** Bounds on the stored value: the headings and workspaces a person sees fit far below them. */
export const MAX_SYNCED_HEADINGS = 100;
export const MAX_SYNCED_KEYS = 150;

const SyncedEntrySchema = z.object({
  keys: z.array(z.string()),
  updatedAt: z.string(),
});
export type SyncedEntry = z.infer<typeof SyncedEntrySchema>;

const SyncedSortSchema = z.object({
  value: z.enum(["manual", "created", "lastPrompt"]),
  updatedAt: z.string(),
});
export type SyncedSort = z.infer<typeof SyncedSortSchema>;

const SyncedValueSchema = z.object({
  format: z.literal(1),
  sort: SyncedSortSchema.nullable(),
  projects: SyncedEntrySchema.nullable(),
  workspaces: z.record(z.string(), SyncedEntrySchema),
});
/** The value as Core stores it. */
export type SyncedSidebarOrder = z.infer<typeof SyncedValueSchema>;

export const EMPTY_SYNCED_ORDER: SyncedSidebarOrder = {
  format: 1,
  sort: null,
  projects: null,
  workspaces: {},
};

/** The device's order, as Paseo's local order store holds it. */
export interface LocalSidebarOrder {
  workspaceSort: WorkspaceSort;
  projectOrder: readonly string[];
  workspaceOrderByProject: Readonly<Record<string, readonly string[]>>;
}

/** When each local entry's order was set: by the person in this window, or adopted from Core. */
export interface SidebarOrderStamps {
  sort: string | null;
  projects: string | null;
  workspaces: Readonly<Record<string, string>>;
}

export const EMPTY_STAMPS: SidebarOrderStamps = { sort: null, projects: null, workspaces: {} };

/** What Core holds; anything it cannot read as this format counts as nothing stored. */
export function parseSyncedSidebarOrder(value: unknown): SyncedSidebarOrder {
  const parsed = SyncedValueSchema.safeParse(value);
  return parsed.success ? parsed.data : EMPTY_SYNCED_ORDER;
}

export interface SidebarOrderReconcile {
  /** The orders this window takes from Core. */
  adopt: {
    sort: WorkspaceSort | null;
    projects: string[] | null;
    workspaces: Array<{ key: string; keys: string[] }>;
  };
  /** The stamps after the adoption and the upload. */
  stamps: SidebarOrderStamps;
  /** The value to write to Core, or null when Core already holds it. */
  upload: SyncedSidebarOrder | null;
}

/** Newer than `than`; a missing stamp is older than any. */
function newer(stamp: string | null | undefined, than: string | null | undefined): boolean {
  if (!stamp) return false;
  if (!than) return true;
  return stamp > than;
}

/**
 * One window's sync against what Core holds. Per entry: Core's newer order is adopted; this
 * window's newer order is sent. `seed` (the device's first sync) also sends an order this device
 * held before it ever synced, stamped older than any edit, where Core has none for that entry (a
 * sort only when the person picked one: Paseo's default says nothing).
 */
export function reconcileSidebarOrder(input: {
  local: LocalSidebarOrder;
  stamps: SidebarOrderStamps;
  remote: SyncedSidebarOrder;
  seed: boolean;
}): SidebarOrderReconcile {
  const { local, remote } = input;
  const stamps = {
    sort: input.stamps.sort,
    projects: input.stamps.projects,
    workspaces: { ...input.stamps.workspaces },
  };
  const merged: SyncedSidebarOrder = {
    format: 1,
    sort: remote.sort,
    projects: remote.projects,
    workspaces: { ...remote.workspaces },
  };
  const adopt: SidebarOrderReconcile["adopt"] = { sort: null, projects: null, workspaces: [] };

  if (remote.sort && newer(remote.sort.updatedAt, stamps.sort)) {
    adopt.sort = remote.sort.value;
    stamps.sort = remote.sort.updatedAt;
  } else if (stamps.sort && newer(stamps.sort, remote.sort?.updatedAt)) {
    merged.sort = { value: local.workspaceSort, updatedAt: stamps.sort };
  } else if (!stamps.sort && !remote.sort && input.seed && local.workspaceSort !== DEFAULT_SORT) {
    merged.sort = { value: local.workspaceSort, updatedAt: SEED_STAMP };
    stamps.sort = SEED_STAMP;
  }

  const projectStamp = settleEntry({
    localKeys: local.projectOrder,
    localStamp: stamps.projects,
    remote: remote.projects,
    seed: input.seed,
  });
  if (projectStamp.adopt) adopt.projects = projectStamp.adopt;
  if (projectStamp.upload) merged.projects = projectStamp.upload;
  stamps.projects = projectStamp.stamp;

  const keys = new Set([
    ...Object.keys(local.workspaceOrderByProject),
    ...Object.keys(remote.workspaces),
  ]);
  for (const key of keys) {
    const settled = settleEntry({
      localKeys: local.workspaceOrderByProject[key] ?? [],
      localStamp: stamps.workspaces[key] ?? null,
      remote: remote.workspaces[key] ?? null,
      seed: input.seed,
    });
    if (settled.adopt) adopt.workspaces.push({ key, keys: settled.adopt });
    if (settled.upload) merged.workspaces[key] = settled.upload;
    if (settled.stamp) stamps.workspaces[key] = settled.stamp;
  }

  const bounded = boundSyncedSidebarOrder(merged);
  const upload = sameSyncedOrder(bounded, boundSyncedSidebarOrder(remote)) ? null : bounded;
  return { adopt, stamps, upload };
}

function settleEntry(input: {
  localKeys: readonly string[];
  localStamp: string | null;
  remote: SyncedEntry | null;
  seed: boolean;
}): { adopt: string[] | null; upload: SyncedEntry | null; stamp: string | null } {
  const { remote, localStamp } = input;
  if (remote && newer(remote.updatedAt, localStamp)) {
    return { adopt: [...remote.keys], upload: null, stamp: remote.updatedAt };
  }
  if (input.localKeys.length === 0) return { adopt: null, upload: null, stamp: localStamp };
  if (localStamp && newer(localStamp, remote?.updatedAt)) {
    return {
      adopt: null,
      upload: { keys: [...input.localKeys], updatedAt: localStamp },
      stamp: localStamp,
    };
  }
  if (!localStamp && !remote && input.seed) {
    return {
      adopt: null,
      upload: { keys: [...input.localKeys], updatedAt: SEED_STAMP },
      stamp: SEED_STAMP,
    };
  }
  return { adopt: null, upload: null, stamp: localStamp };
}

/**
 * The value within its bounds: the most recently set headings, each with the first keys of its
 * order. Paseo puts a new workspace first and a drag puts the rows it moved first, so the tail
 * holds the workspaces gone longest.
 */
export function boundSyncedSidebarOrder(value: SyncedSidebarOrder): SyncedSidebarOrder {
  const workspaces = Object.entries(value.workspaces)
    .sort(newestFirst)
    .slice(0, MAX_SYNCED_HEADINGS)
    .map(([key, entry]) => [key, boundEntry(entry, MAX_SYNCED_KEYS)] as const);
  return {
    format: 1,
    sort: value.sort,
    projects: value.projects ? boundEntry(value.projects, MAX_SYNCED_HEADINGS * 3) : null,
    workspaces: Object.fromEntries(workspaces),
  };
}

function newestFirst(
  [leftKey, left]: [string, SyncedEntry],
  [rightKey, right]: [string, SyncedEntry],
): number {
  if (left.updatedAt === right.updatedAt) return leftKey.localeCompare(rightKey);
  return left.updatedAt > right.updatedAt ? -1 : 1;
}

function boundEntry(entry: SyncedEntry, max: number): SyncedEntry {
  return entry.keys.length > max ? { ...entry, keys: entry.keys.slice(0, max) } : entry;
}

function sameEntry(left: SyncedEntry | null | undefined, right: SyncedEntry | null | undefined) {
  if (!left || !right) return !left && !right;
  return (
    left.updatedAt === right.updatedAt &&
    left.keys.length === right.keys.length &&
    left.keys.every((key, index) => key === right.keys[index])
  );
}

function sameSyncedOrder(left: SyncedSidebarOrder, right: SyncedSidebarOrder): boolean {
  const leftKeys = Object.keys(left.workspaces);
  return (
    left.sort?.value === right.sort?.value &&
    left.sort?.updatedAt === right.sort?.updatedAt &&
    sameEntry(left.projects, right.projects) &&
    leftKeys.length === Object.keys(right.workspaces).length &&
    leftKeys.every((key) => sameEntry(left.workspaces[key], right.workspaces[key]))
  );
}
