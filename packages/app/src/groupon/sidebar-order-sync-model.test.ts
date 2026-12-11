// Added for Groupon Desk (fork of Paseo, Apache-2.0): the sidebar order's sync between a window and Core.
import { describe, expect, it } from "vitest";
import {
  boundSyncedSidebarOrder,
  EMPTY_STAMPS,
  EMPTY_SYNCED_ORDER,
  MAX_SYNCED_HEADINGS,
  MAX_SYNCED_KEYS,
  parseSyncedSidebarOrder,
  reconcileSidebarOrder,
  SEED_STAMP,
  type LocalSidebarOrder,
  type SyncedSidebarOrder,
} from "./sidebar-order-sync-model";

const heading = "remote:github.com/owner/repo";
const EARLY = "2026-12-11T08:00:00.000Z";
const LATE = "2026-12-11T09:00:00.000Z";

const local = (input: Partial<LocalSidebarOrder> = {}): LocalSidebarOrder => ({
  workspaceSort: "manual",
  projectOrder: [],
  workspaceOrderByProject: {},
  ...input,
});

const remoteWith = (input: Partial<SyncedSidebarOrder>): SyncedSidebarOrder => ({
  ...EMPTY_SYNCED_ORDER,
  ...input,
});

describe("reconcileSidebarOrder", () => {
  it("adopts the order another window set later and sends nothing", () => {
    const result = reconcileSidebarOrder({
      local: local({ workspaceOrderByProject: { [heading]: ["mac:a", "server:b"] } }),
      stamps: { ...EMPTY_STAMPS, workspaces: { [heading]: EARLY } },
      remote: remoteWith({
        workspaces: { [heading]: { keys: ["server:b", "mac:a"], updatedAt: LATE } },
      }),
      seed: false,
    });

    expect(result.adopt.workspaces).toEqual([{ key: heading, keys: ["server:b", "mac:a"] }]);
    expect(result.stamps.workspaces[heading]).toBe(LATE);
    expect(result.upload).toBeNull();
  });

  it("sends this window's later order, keeping and taking every other heading Core holds", () => {
    const other = { keys: ["mac:x"], updatedAt: EARLY };
    const result = reconcileSidebarOrder({
      local: local({ workspaceOrderByProject: { [heading]: ["server:b", "mac:a"] } }),
      stamps: { ...EMPTY_STAMPS, workspaces: { [heading]: LATE } },
      remote: remoteWith({
        workspaces: {
          [heading]: { keys: ["mac:a", "server:b"], updatedAt: EARLY },
          other,
        },
      }),
      seed: false,
    });

    expect(result.adopt.workspaces).toEqual([{ key: "other", keys: ["mac:x"] }]);
    expect(result.upload?.workspaces).toEqual({
      [heading]: { keys: ["server:b", "mac:a"], updatedAt: LATE },
      other,
    });
  });

  it("takes Core's order for a heading this window never stamped, never its own", () => {
    const result = reconcileSidebarOrder({
      local: local({
        workspaceSort: "created",
        workspaceOrderByProject: { [heading]: ["mac:a", "server:b"] },
      }),
      stamps: EMPTY_STAMPS,
      remote: remoteWith({
        workspaces: { [heading]: { keys: ["server:b", "mac:a"], updatedAt: SEED_STAMP } },
      }),
      seed: true,
    });

    expect(result.adopt.workspaces).toEqual([{ key: heading, keys: ["server:b", "mac:a"] }]);
    expect(result.upload).toBeNull();
  });

  it("offers the device's earlier orders once, older than any edit, where Core has none", () => {
    const order = local({
      workspaceSort: "manual",
      projectOrder: [heading],
      workspaceOrderByProject: { [heading]: ["mac:a", "server:b"] },
    });

    const seeded = reconcileSidebarOrder({
      local: order,
      stamps: EMPTY_STAMPS,
      remote: EMPTY_SYNCED_ORDER,
      seed: true,
    });
    const unseeded = reconcileSidebarOrder({
      local: order,
      stamps: EMPTY_STAMPS,
      remote: EMPTY_SYNCED_ORDER,
      seed: false,
    });

    expect(seeded.upload).toEqual({
      format: 1,
      sort: { value: "manual", updatedAt: SEED_STAMP },
      projects: { keys: [heading], updatedAt: SEED_STAMP },
      workspaces: { [heading]: { keys: ["mac:a", "server:b"], updatedAt: SEED_STAMP } },
    });
    expect(seeded.stamps).toEqual({
      sort: SEED_STAMP,
      projects: SEED_STAMP,
      workspaces: { [heading]: SEED_STAMP },
    });
    expect(unseeded.upload).toBeNull();
  });

  it("never offers Paseo's default sort, which the person did not pick", () => {
    const result = reconcileSidebarOrder({
      local: local({ workspaceSort: "created" }),
      stamps: EMPTY_STAMPS,
      remote: EMPTY_SYNCED_ORDER,
      seed: true,
    });

    expect(result.upload).toBeNull();
    expect(result.stamps.sort).toBeNull();
  });

  it("adopts the sort the person picked in another window, and sends the one picked here later", () => {
    const adopted = reconcileSidebarOrder({
      local: local({ workspaceSort: "created" }),
      stamps: EMPTY_STAMPS,
      remote: remoteWith({ sort: { value: "manual", updatedAt: EARLY } }),
      seed: false,
    });
    const sent = reconcileSidebarOrder({
      local: local({ workspaceSort: "lastPrompt" }),
      stamps: { ...EMPTY_STAMPS, sort: LATE },
      remote: remoteWith({ sort: { value: "manual", updatedAt: EARLY } }),
      seed: false,
    });

    expect(adopted.adopt.sort).toBe("manual");
    expect(adopted.stamps.sort).toBe(EARLY);
    expect(sent.adopt.sort).toBeNull();
    expect(sent.upload?.sort).toEqual({ value: "lastPrompt", updatedAt: LATE });
  });

  it("sends nothing when Core already holds this window's order", () => {
    const result = reconcileSidebarOrder({
      local: local({
        projectOrder: [heading],
        workspaceOrderByProject: { [heading]: ["mac:a"] },
      }),
      stamps: { sort: null, projects: EARLY, workspaces: { [heading]: EARLY } },
      remote: remoteWith({
        projects: { keys: [heading], updatedAt: EARLY },
        workspaces: { [heading]: { keys: ["mac:a"], updatedAt: EARLY } },
      }),
      seed: false,
    });

    expect(result.adopt).toEqual({ sort: null, projects: null, workspaces: [] });
    expect(result.upload).toBeNull();
  });
});

describe("boundSyncedSidebarOrder", () => {
  it("keeps the most recently set headings and the first keys of each", () => {
    const workspaces: SyncedSidebarOrder["workspaces"] = {};
    for (let index = 0; index <= MAX_SYNCED_HEADINGS; index += 1) {
      workspaces[`heading-${index}`] = {
        keys: Array.from({ length: MAX_SYNCED_KEYS + 5 }, (_, key) => `srv:${key}`),
        updatedAt: new Date(Date.UTC(2026, 11, 11, 0, 0, index)).toISOString(),
      };
    }

    const bounded = boundSyncedSidebarOrder(remoteWith({ workspaces }));

    expect(Object.keys(bounded.workspaces)).toHaveLength(MAX_SYNCED_HEADINGS);
    expect(bounded.workspaces["heading-0"]).toBeUndefined();
    expect(bounded.workspaces[`heading-${MAX_SYNCED_HEADINGS}`]?.keys).toHaveLength(
      MAX_SYNCED_KEYS,
    );
    expect(bounded.workspaces[`heading-${MAX_SYNCED_HEADINGS}`]?.keys[0]).toBe("srv:0");
  });

  it("does not send a heading the bound drops again and again", () => {
    const workspaces: SyncedSidebarOrder["workspaces"] = {};
    for (let index = 0; index < MAX_SYNCED_HEADINGS; index += 1) {
      workspaces[`heading-${index}`] = { keys: ["srv:a"], updatedAt: LATE };
    }

    const result = reconcileSidebarOrder({
      local: local({ workspaceOrderByProject: { oldest: ["srv:a"] } }),
      stamps: { ...EMPTY_STAMPS, workspaces: { oldest: EARLY } },
      remote: remoteWith({ workspaces }),
      seed: false,
    });

    expect(result.upload).toBeNull();
  });
});

describe("parseSyncedSidebarOrder", () => {
  it("reads anything that is not this format as nothing stored", () => {
    expect(parseSyncedSidebarOrder(null)).toEqual(EMPTY_SYNCED_ORDER);
    expect(parseSyncedSidebarOrder({ format: 2 })).toEqual(EMPTY_SYNCED_ORDER);
    expect(parseSyncedSidebarOrder("order")).toEqual(EMPTY_SYNCED_ORDER);
  });
});
