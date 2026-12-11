// Added for Groupon Desk (fork of Paseo, Apache-2.0): the window keeps the sidebar's order in step with the person's other windows through Core.

/**
 * Keeps this window's sidebar order (`stores/sidebar-order-store.ts`, Paseo's, on this device) in
 * step with the person's order in Core (`sidebar-order-sync-model.ts`).
 *
 * When it syncs (`GrouponSidebarOrderSync`, mounted once behind the gate):
 * - once the person is signed in and both stores have loaded from the device
 * - a second after the person moves a workspace or a heading, or picks the sort
 *   (`noteSidebarOrderEdit`, called by the drag handlers and the sort menu); a failed send is
 *   tried again after the back-off (`core-backoff.ts`) until it lands
 * - when the window comes back to the foreground or gets the focus, at most every 5 s
 * No timer reads Core (Tomas Zaruba's decision of 2026-11-30: no polling of Core); a window left
 * open beside another takes the other's order when the person returns to it.
 *
 * One sync is a read of the preference, then, in one synchronous step, the adoption of Core's
 * newer orders and the stamps, then a write when this window holds something newer. Syncs never
 * overlap: one asked for during another runs once after it.
 *
 * The stamps belong to one person on one Core: another person signing in on this device starts
 * from none and never sends the orders this device held before.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect } from "react";
import { AppState } from "react-native";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { z } from "zod";
import { isWeb } from "@/constants/platform";
import { createValidatedPersistStorage } from "@/storage/validated-persist-storage";
import { useSidebarOrderStore } from "@/stores/sidebar-order-store";
import { useSidebarViewStore } from "@/stores/sidebar-view-store";
import { Backoff, retryableFailure, type BackoffClock } from "./core-backoff";
import { grouponRequest, grouponSend, useGrouponStore } from "./session";
import {
  EMPTY_STAMPS,
  parseSyncedSidebarOrder,
  reconcileSidebarOrder,
  SIDEBAR_ORDER_PREFERENCE_KEY,
  type LocalSidebarOrder,
  type SidebarOrderReconcile,
  type SidebarOrderStamps,
  type SyncedSidebarOrder,
} from "./sidebar-order-sync-model";

/** A second after an edit: a drag that settles in steps sends once. */
export const SIDEBAR_ORDER_EDIT_DELAY_MS = 1_000;
/** Coming back to the window syncs at most this often. */
export const SIDEBAR_ORDER_NUDGE_GAP_MS = 5_000;

/** Which order the person changed. */
export type SidebarOrderEdit =
  | { kind: "sort" }
  | { kind: "projects" }
  | { kind: "workspaces"; projectViewKey: string };

interface StampsState extends SidebarOrderStamps {
  /** The person (`<core>\u0000<user id>`) the stamps are theirs; null before the first sync. */
  owner: string | null;
  /** Whether this device's orders from before its first sync were offered to Core. */
  seeded: boolean;
}

const StampsSchema = z.object({
  owner: z.string().nullable(),
  seeded: z.boolean(),
  sort: z.string().nullable(),
  projects: z.string().nullable(),
  workspaces: z.record(z.string(), z.string()),
});

export const useSidebarOrderStampsStore = create<StampsState>()(
  persist((): StampsState => ({ ...EMPTY_STAMPS, owner: null, seeded: false }), {
    name: "groupon-sidebar-order-stamps",
    storage: createValidatedPersistStorage(AsyncStorage, StampsSchema),
    version: 1,
  }),
);

function stampEdit(edit: SidebarOrderEdit, at: string): void {
  useSidebarOrderStampsStore.setState((state) => {
    if (edit.kind === "workspaces") {
      return { workspaces: { ...state.workspaces, [edit.projectViewKey]: at } };
    }
    return edit.kind === "sort" ? { sort: at } : { projects: at };
  });
}

export interface SidebarOrderSyncDeps extends BackoffClock {
  /** Resolves once the local stores have loaded from the device. */
  ready: () => Promise<void>;
  /** Core's value for the preference, or null when the person has none. */
  read: () => Promise<unknown>;
  write: (value: SyncedSidebarOrder) => Promise<void>;
  /** This window's order and stamps, read and taken in one synchronous step. */
  local: () => { order: LocalSidebarOrder; stamps: SidebarOrderStamps; seed: boolean };
  apply: (result: SidebarOrderReconcile) => void;
  onError?: (error: unknown) => void;
}

export interface SidebarOrderSync {
  syncNow: () => void;
  /** An edit: sync after `SIDEBAR_ORDER_EDIT_DELAY_MS`, and until it lands. */
  edited: () => void;
  /** The window came back: sync unless one started within `SIDEBAR_ORDER_NUDGE_GAP_MS`. */
  nudge: () => void;
  stop: () => void;
}

export function createSidebarOrderSync(deps: SidebarOrderSyncDeps): SidebarOrderSync {
  const now = deps.now ?? Date.now;
  const backoff = new Backoff({ random: deps.random, now: deps.now });
  let stopped = false;
  let running = false;
  let again = false;
  let lastStartedAt = Number.NEGATIVE_INFINITY;
  let editGeneration = 0;
  let sentGeneration = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const schedule = (delayMs: number) => {
    if (stopped) return;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      syncNow();
    }, delayMs);
  };

  const run = async () => {
    const generation = editGeneration;
    await deps.ready();
    const remote = parseSyncedSidebarOrder(await deps.read());
    if (stopped) return;
    const local = deps.local();
    const result = reconcileSidebarOrder({
      local: local.order,
      stamps: local.stamps,
      remote,
      seed: local.seed,
    });
    deps.apply(result);
    if (result.upload) await deps.write(result.upload);
    sentGeneration = Math.max(sentGeneration, generation);
  };

  const syncNow = () => {
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    lastStartedAt = now();
    void run()
      .then(() => {
        backoff.succeed();
        return null;
      })
      .catch((error: unknown) => {
        if (stopped) return;
        deps.onError?.(error);
        const failure = retryableFailure(error);
        if (failure && sentGeneration < editGeneration) {
          schedule(backoff.fail(failure.retryAfterMs));
        }
      })
      .finally(() => {
        running = false;
        if (again && !stopped) {
          again = false;
          syncNow();
        }
      });
  };

  return {
    syncNow,
    edited: () => {
      editGeneration += 1;
      schedule(SIDEBAR_ORDER_EDIT_DELAY_MS);
    },
    nudge: () => {
      if (now() - lastStartedAt < SIDEBAR_ORDER_NUDGE_GAP_MS) return;
      syncNow();
    },
    stop: () => {
      stopped = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}

interface Hydrating {
  persist: { hasHydrated: () => boolean; onFinishHydration: (listener: () => void) => () => void };
}

function hydrated(store: Hydrating): Promise<void> {
  if (store.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = store.persist.onFinishHydration(() => {
      unsubscribe();
      resolve();
    });
  });
}

/** The person's stamps: another person's start over, and never offer this device's old orders. */
function claimStamps(owner: string): StampsState {
  const state = useSidebarOrderStampsStore.getState();
  if (state.owner === owner) return state;
  const claimed =
    state.owner === null ? { ...state, owner } : { ...EMPTY_STAMPS, owner, seeded: true };
  useSidebarOrderStampsStore.setState(claimed);
  return claimed;
}

function coreDeps(owner: string): SidebarOrderSyncDeps {
  const path = `/user/preferences/${encodeURIComponent(SIDEBAR_ORDER_PREFERENCE_KEY)}`;
  return {
    ready: () =>
      Promise.all([hydrated(useSidebarOrderStore), hydrated(useSidebarOrderStampsStore)]).then(
        () => undefined,
      ),
    read: async () => {
      const answer = await grouponRequest<{ preferences?: Record<string, unknown> }>(
        `/user/preferences?namespaces=${encodeURIComponent(SIDEBAR_ORDER_PREFERENCE_KEY)}`,
      );
      return answer.preferences?.[SIDEBAR_ORDER_PREFERENCE_KEY] ?? null;
    },
    write: async (value) => {
      await grouponSend(path, "PUT", { value });
    },
    local: () => {
      const stamps = claimStamps(owner);
      const order = useSidebarOrderStore.getState();
      return {
        order: {
          workspaceSort: useSidebarViewStore.getState().workspaceSort,
          projectOrder: order.projectOrder,
          workspaceOrderByProject: order.workspaceOrderByProject,
        },
        stamps,
        seed: !stamps.seeded,
      };
    },
    apply: ({ adopt, stamps }) => {
      if (adopt.sort) useSidebarViewStore.getState().setWorkspaceSort(adopt.sort);
      const orderStore = useSidebarOrderStore.getState();
      if (adopt.projects) orderStore.setProjectOrder(adopt.projects);
      for (const entry of adopt.workspaces) orderStore.setWorkspaceOrder(entry.key, entry.keys);
      useSidebarOrderStampsStore.setState({ ...stamps, seeded: true });
    },
    onError: (error) => console.warn("[groupon] sidebar order sync failed", error),
  };
}

let activeSync: SidebarOrderSync | null = null;

/** The person changed the sidebar's order in this window: stamp it and send it. */
export function noteSidebarOrderEdit(edit: SidebarOrderEdit): void {
  stampEdit(edit, new Date().toISOString());
  activeSync?.edited();
}

function ownerOf(state: ReturnType<typeof useGrouponStore.getState>): string | null {
  const userId = state.identity?.userId;
  return state.status === "ready" && userId ? `${state.coreUrl}\u0000${userId}` : null;
}

/** Mounted once behind the gate; renders nothing. */
export function GrouponSidebarOrderSync(): null {
  const owner = useGrouponStore(ownerOf);
  useEffect(() => {
    if (owner === null) return;
    const sync = createSidebarOrderSync(coreDeps(owner));
    activeSync = sync;
    sync.syncNow();
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") sync.nudge();
    });
    const onFocus = () => sync.nudge();
    if (isWeb) window.addEventListener("focus", onFocus);
    return () => {
      if (activeSync === sync) activeSync = null;
      sync.stop();
      appState.remove();
      if (isWeb) window.removeEventListener("focus", onFocus);
    };
  }, [owner]);
  return null;
}
