// Added for Groupon Desk (fork of Paseo, Apache-2.0): when the window syncs the sidebar order with Core.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn().mockResolvedValue(null),
    setItem: vi.fn().mockResolvedValue(undefined),
    removeItem: vi.fn().mockResolvedValue(undefined),
  },
}));

import {
  createSidebarOrderSync,
  SIDEBAR_ORDER_EDIT_DELAY_MS,
  SIDEBAR_ORDER_NUDGE_GAP_MS,
  type SidebarOrderSyncDeps,
} from "./sidebar-order-sync";
import {
  EMPTY_STAMPS,
  type SidebarOrderStamps,
  type SyncedSidebarOrder,
} from "./sidebar-order-sync-model";

const heading = "remote:github.com/owner/repo";

interface Harness {
  deps: SidebarOrderSyncDeps;
  reads: number;
  writes: SyncedSidebarOrder[];
  stamps: SidebarOrderStamps;
  order: string[];
  failNextWrites: number;
  pendingRead: (() => void) | null;
  holdReads: boolean;
}

function harness(): Harness {
  const state: Harness = {
    reads: 0,
    writes: [],
    stamps: EMPTY_STAMPS,
    order: ["mac:a", "server:b"],
    failNextWrites: 0,
    pendingRead: null,
    holdReads: false,
    deps: null as unknown as SidebarOrderSyncDeps,
  };
  let stored: unknown = null;
  state.deps = {
    random: () => 0.5,
    now: () => Date.now(),
    ready: async () => undefined,
    read: async () => {
      state.reads += 1;
      if (state.holdReads) await new Promise<void>((resolve) => (state.pendingRead = resolve));
      return stored;
    },
    write: async (value) => {
      if (state.failNextWrites > 0) {
        state.failNextWrites -= 1;
        throw Object.assign(new Error("Core is busy."), { retryable: true, retryAfterMs: 2_000 });
      }
      state.writes.push(value);
      stored = value;
    },
    local: () => ({
      order: {
        workspaceSort: "created",
        projectOrder: [],
        workspaceOrderByProject: { [heading]: state.order },
      },
      stamps: state.stamps,
      seed: false,
    }),
    apply: (result) => {
      state.stamps = result.stamps;
      for (const entry of result.adopt.workspaces) state.order = entry.keys;
    },
  };
  return state;
}

function edit(state: Harness, order: string[]): void {
  state.order = order;
  state.stamps = {
    ...state.stamps,
    workspaces: { ...state.stamps.workspaces, [heading]: new Date().toISOString() },
  };
}

describe("createSidebarOrderSync", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-11T10:00:00.000Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends a drag a second after it, once for edits that settle in steps", async () => {
    const state = harness();
    const sync = createSidebarOrderSync(state.deps);

    edit(state, ["server:b", "mac:a"]);
    sync.edited();
    await vi.advanceTimersByTimeAsync(SIDEBAR_ORDER_EDIT_DELAY_MS / 2);
    edit(state, ["server:b", "mac:a"]);
    sync.edited();
    expect(state.reads).toBe(0);
    await vi.advanceTimersByTimeAsync(SIDEBAR_ORDER_EDIT_DELAY_MS);

    expect(state.reads).toBe(1);
    expect(state.writes).toHaveLength(1);
    expect(state.writes[0]?.workspaces[heading]?.keys).toEqual(["server:b", "mac:a"]);
    sync.stop();
  });

  it("never runs two syncs at once, and runs once more for a request made during one", async () => {
    const state = harness();
    state.holdReads = true;
    const sync = createSidebarOrderSync(state.deps);

    sync.syncNow();
    sync.syncNow();
    sync.syncNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(state.reads).toBe(1);

    state.holdReads = false;
    state.pendingRead?.();
    await vi.advanceTimersByTimeAsync(0);

    expect(state.reads).toBe(2);
    sync.stop();
  });

  it("tries a failed send again after Core's back-off until it lands", async () => {
    const state = harness();
    state.failNextWrites = 1;
    const sync = createSidebarOrderSync(state.deps);

    edit(state, ["server:b", "mac:a"]);
    sync.edited();
    await vi.advanceTimersByTimeAsync(SIDEBAR_ORDER_EDIT_DELAY_MS);
    expect(state.writes).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1_999);
    expect(state.reads).toBe(1);
    await vi.advanceTimersByTimeAsync(1);

    expect(state.reads).toBe(2);
    expect(state.writes).toHaveLength(1);
    sync.stop();
  });

  it("syncs when the window comes back, at most every five seconds", async () => {
    const state = harness();
    const sync = createSidebarOrderSync(state.deps);

    sync.nudge();
    await vi.advanceTimersByTimeAsync(0);
    sync.nudge();
    await vi.advanceTimersByTimeAsync(0);
    expect(state.reads).toBe(1);

    await vi.advanceTimersByTimeAsync(SIDEBAR_ORDER_NUDGE_GAP_MS);
    sync.nudge();
    await vi.advanceTimersByTimeAsync(0);
    expect(state.reads).toBe(2);
    sync.stop();
  });

  it("adopts another window's later order without sending this one's", async () => {
    const first = harness();
    const firstSync = createSidebarOrderSync(first.deps);
    edit(first, ["server:b", "mac:a"]);
    firstSync.edited();
    await vi.advanceTimersByTimeAsync(SIDEBAR_ORDER_EDIT_DELAY_MS);

    const second = harness();
    second.deps.read = async () => first.writes.at(-1) ?? null;
    const secondSync = createSidebarOrderSync(second.deps);
    secondSync.syncNow();
    await vi.advanceTimersByTimeAsync(0);

    expect(second.order).toEqual(["server:b", "mac:a"]);
    expect(second.writes).toHaveLength(0);
    firstSync.stop();
    secondSync.stop();
  });
});
