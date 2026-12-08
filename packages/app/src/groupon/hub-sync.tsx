// Added for Groupon Desk (fork of Paseo, Apache-2.0): every Mac on the hub becomes a Paseo host, through the hand's door or through Core; this Mac's connects directly; the list stays current while the window is open; a Mac the hub no longer names loses its host.

/**
 * After sign-in, the person's Macs come from the hub (`GET /user/groupon_desk/machines`). Each Mac
 * whose hand registered a Paseo pairing offer carries it sealed under the person's relay key, with
 * the daemon's password beside it since 2026-10-26 (`sealed-pairing.ts`: Paseo 0.13 asks a relay
 * client for it); it is opened here with the seal key and added as a Paseo host over Core's relay
 * with that password, so Paseo's own
 * workspace and agent screens work against that Mac. A Mac whose offer does not open (another
 * vault) or that has none is listed, not added.
 *
 * Which way the relay is reached depends on the device:
 * - a desktop app on a Mac that runs the hand: through that hand's door, the address the offer
 *   names (`127.0.0.1:<6771 + 100 x slot>`), and its own Mac also directly (`local-daemon.ts`),
 *   which Paseo prefers; the relay stays its fallback
 * - anything else (the web build on a phone or a laptop, a desktop app on a Mac without a hand):
 *   straight to Core, whose address replaces the door's (`core-relay.ts`, the phone's path); the
 *   daemon's key in the offer, and so the end-to-end seal, is the same either way
 *
 * The list stays current while the window is open (`GrouponHubSync`, `createHubResync`): a Mac
 * that signs in, or whose hand starts or stops, after the window opened shows up without a
 * restart, and no timer reads Core for it (Tomas Zaruba's decision of 2026-11-30: push on
 * change). The hub is read again
 * - when the hub pushes `DESK_RELAY` `machines` (`hub-push-sync.tsx`): a Mac registered, renamed,
 *   removed, or its daemon came onto the realtime server's relay or left it
 * - when the push socket comes back after a drop, or missed frames it cannot replay (`resync`)
 * - when Paseo's runtime sees a hub Mac's connection go online or drop: the cheap signal the app
 *   already has, for a Mac it already knows
 * - while a chooser of Macs shows this Mac greyed and this Mac's daemon has started meanwhile
 *   (`add-to-mac-model.ts`' `shouldResyncForThisMac`), so the row enables without waiting
 * A nudge (the relay signal) follows the previous read by at least 5 s; a push reads at once.
 * Two reads never overlap: a push during a read makes one more. A read that fails keeps the last
 * list and its error line until a read succeeds. A read Core could not serve (429, 5xx,
 * unreachable) is asked again after the back-off (`core-backoff.ts`), and nothing reads sooner.
 *
 * Every read also asks the desktop app which hub Mac it runs on (`readThisMachineId`), so this Mac
 * is named and listed first even while its hand, and so its daemon, is not running.
 *
 * A Mac the hub no longer names (forgotten: sold, wiped, a test server gone) loses its host after
 * the read (`forgottenHostIds`): otherwise Paseo keeps it saved for good, its workspaces stay in
 * the sidebar, and archiving one waits on a daemon that never answers. Only a host reached through
 * a relay alone goes (no host is added by hand here; a direct one is this Mac's own daemon), and
 * nothing goes while a Mac's offer failed to open or the hub lists no Mac at all.
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { create } from "zustand";
import {
  getHostRuntimeStore,
  isHostRuntimeConnected,
  useHostRegistryStatus,
} from "@/runtime/host-runtime";
import type { HostProfile } from "@/types/host-connection";
import { Backoff, retryableFailure, type BackoffClock } from "./core-backoff";
import { coreRelayEndpoint } from "./core-relay";
import { openSealedText } from "./crypto";
import {
  fetchMachines,
  machineLabel,
  PAIRING_OFFER_KIND,
  saveMachineAlias,
  type HubMachine,
} from "./hub";
import { subscribeHubPush } from "./hub-push-sync";
import { readSealedPairing } from "./sealed-pairing";
import {
  localListenFor,
  readLocalDaemons,
  readThisMachineId,
  type LocalDaemon,
} from "./local-daemon";
import { useGrouponStore } from "./session";

export type HubMachineState = "added" | "noOffer" | "sealedElsewhere" | "failed";

export interface HubMachineView {
  machine: HubMachine;
  label: string;
  state: HubMachineState;
  serverId: string | null;
  /** The daemon's own address when it runs on this Mac and is reached directly; null otherwise. */
  direct: string | null;
  /** The Mac the window runs on: Groupon Desk's id for it, or its daemon answering directly. */
  thisMac: boolean;
  /** The relay the host was added through: the hand's door, or Core's address; null when not added. */
  relay: string | null;
  error: string | null;
}

interface HubMachinesState {
  machines: HubMachineView[];
  /** This Mac's hub id (Groupon Desk's own), known even while its hand is not running; null off the desktop app. */
  thisMachineId: string | null;
  syncing: boolean;
  lastSyncAt: string | null;
  error: string | null;
  /** Reads the hub; a failure stays on `error` and is not thrown (for screens). */
  sync: () => Promise<void>;
  /** The same read, rejecting when it failed, so a schedule can back off. */
  syncOrThrow: () => Promise<void>;
}

/** The serverId inside an offer URL (`#offer=<base64url JSON>`), for the list; null if unreadable. */
function serverIdOf(offerUrl: string): string | null {
  const marker = offerUrl.indexOf("#offer=");
  if (marker < 0) return null;
  try {
    const b64 = offerUrl
      .slice(marker + 7)
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const json = JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, "="))) as {
      serverId?: unknown;
    };
    return typeof json.serverId === "string" ? json.serverId : null;
  } catch {
    return null;
  }
}

/**
 * The relay a device reaches the person's Macs through: the hand's door when this device runs a
 * hand (its desktop app sees a local daemon), else Groupon's Core itself; null keeps the offer's.
 */
export function relayForDevice(
  localDaemons: readonly LocalDaemon[],
  coreUrl: string,
): { endpoint: string; useTls: boolean } | null {
  return localDaemons.length > 0 ? null : coreRelayEndpoint(coreUrl);
}

export async function addMachine(
  machine: HubMachine,
  sealKey: Uint8Array,
  localDaemons: readonly LocalDaemon[] = [],
  viaCore: { endpoint: string; useTls: boolean } | null = null,
  thisMachineId: string | null = null,
): Promise<HubMachineView> {
  const label = machineLabel(machine);
  const thisMac = thisMachineId !== null && machine.machine === thisMachineId;
  const base = { machine, label, serverId: null, direct: null, thisMac, relay: null, error: null };
  if (!machine.relayOfferSealed) return { ...base, state: "noOffer" };
  const opened = openSealedText(
    machine.relayOfferSealed,
    machine.machine,
    PAIRING_OFFER_KIND,
    sealKey,
  );
  if (opened === null) return { ...base, state: "sealedElsewhere" };
  const pairing = readSealedPairing(opened);
  if (pairing === null) {
    return {
      ...base,
      state: "failed",
      error: "This Mac's pairing is in a form this window cannot read: update Groupon Desk.",
    };
  }
  const { offerUrl } = pairing;
  // Paseo 0.13 admits a relay client only with the daemon's password, which the hand seals beside the offer.
  const password = pairing.password ?? undefined;
  try {
    const store = getHostRuntimeStore();
    const profile = await store.upsertTrustedOffer(offerUrl, label, viaCore ?? undefined, password);
    const relay = profile.connections.find((connection) => connection.type === "relay");
    const direct = localListenFor(localDaemons, profile.serverId);
    if (direct) {
      await store.upsertConnectionFromListen({
        listenAddress: direct,
        serverId: profile.serverId,
        hostname: label,
      });
    }
    return {
      ...base,
      state: "added",
      serverId: profile.serverId,
      direct,
      thisMac: thisMac || direct !== null,
      relay: viaCore?.endpoint ?? (relay?.type === "relay" ? relay.relayEndpoint : null),
    };
  } catch (error) {
    return {
      ...base,
      state: "failed",
      serverId: serverIdOf(offerUrl),
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * The saved hosts of Macs the hub no longer names. Empty while any Mac's daemon is unknown (its
 * offer failed to open without naming it), so a Mac that only failed this read keeps its host,
 * and when the hub lists no Mac at all. A host with a direct connection stays: it is this Mac's.
 */
export function forgottenHostIds(
  hosts: readonly HostProfile[],
  views: readonly HubMachineView[],
): string[] {
  if (views.length === 0) return [];
  if (views.some((view) => view.state === "failed" && view.serverId === null)) return [];
  const named = new Set(views.flatMap((view) => (view.serverId ? [view.serverId] : [])));
  return hosts
    .filter(
      (host) =>
        !named.has(host.serverId) &&
        host.connections.length > 0 &&
        host.connections.every((connection) => connection.type === "relay"),
    )
    .map((host) => host.serverId);
}

/** Removes the hosts of Macs the hub no longer names; one that cannot be removed is left for the next read. */
async function removeForgottenHosts(views: readonly HubMachineView[]): Promise<void> {
  const store = getHostRuntimeStore();
  for (const serverId of forgottenHostIds(store.getHosts(), views)) {
    try {
      await store.removeHost(serverId);
    } catch (error) {
      console.warn("[GrouponHubSync] Failed to remove the host of a Mac the hub forgot", error);
    }
  }
}

export const useHubMachinesStore = create<HubMachinesState>((set, get) => ({
  machines: [],
  thisMachineId: null,
  syncing: false,
  lastSyncAt: null,
  error: null,
  sync: () =>
    get()
      .syncOrThrow()
      .catch(() => undefined),
  syncOrThrow: async () => {
    const { sealKey, coreUrl } = useGrouponStore.getState();
    if (!sealKey || get().syncing) return;
    // The error line stays until a read succeeds, so a failing retry does not blink it away.
    set({ syncing: true });
    try {
      const [{ machines }, localDaemons, thisMachineId] = await Promise.all([
        fetchMachines(),
        readLocalDaemons(),
        readThisMachineId(),
      ]);
      const viaCore = relayForDevice(localDaemons, coreUrl);
      const views: HubMachineView[] = [];
      for (const machine of machines) {
        views.push(await addMachine(machine, sealKey, localDaemons, viaCore, thisMachineId));
      }
      await removeForgottenHosts(views);
      set({
        machines: views,
        thisMachineId,
        lastSyncAt: new Date().toISOString(),
        error: null,
      });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : String(error) });
      throw error;
    } finally {
      set({ syncing: false });
    }
  },
}));

/** Names the hub Mac behind a daemon, so a rename in Settings reaches the picker and Your Macs. */
export async function nameHubMac(serverId: string, alias: string): Promise<void> {
  const views = useHubMachinesStore
    .getState()
    .machines.filter((view) => view.serverId === serverId);
  if (views.length === 0) return;
  for (const view of views) await saveMachineAlias(view.machine.machine, alias);
  await useHubMachinesStore.getState().sync();
}

/** The least time between a nudge's read and the read before it. */
export const HUB_EVENT_RESYNC_GAP_MS = 5_000;

export interface HubResync {
  /** Read now (a push, the first read after sign-in); during a read, one more after it. */
  syncNow(): void;
  /** Something suggests the list moved (a hub Mac's connection): read unless one was just made. */
  nudge(): void;
  stop(): void;
}

/**
 * The hub reads, without React and without a timer of their own: a read on `syncNow`, a nudge's
 * read at least `gapMs` after the previous one, never two at once. A read that failed retryably is
 * asked again after the back-off, and holds back every other read meanwhile.
 */
export function createHubResync({
  sync,
  gapMs = HUB_EVENT_RESYNC_GAP_MS,
  now = Date.now,
  random,
}: {
  sync: () => Promise<void>;
  gapMs?: number;
  now?: () => number;
  random?: BackoffClock["random"];
}): HubResync {
  const backoff = new Backoff({ now, random });
  let retry: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let inFlight = false;
  let again = false;
  let lastStartedAt = Number.NEGATIVE_INFINITY;

  const run = () => {
    if (stopped) return;
    if (inFlight) {
      again = true;
      return;
    }
    if (retry !== null) return;
    inFlight = true;
    lastStartedAt = now();
    void (async () => {
      try {
        await sync();
        backoff.succeed();
      } catch (error) {
        const failure = retryableFailure(error);
        if (failure && !stopped) {
          again = false;
          retry = setTimeout(() => {
            retry = null;
            run();
          }, backoff.fail(failure.retryAfterMs));
        }
      }
      inFlight = false;
      if (again) {
        again = false;
        run();
      }
    })();
  };

  return {
    syncNow: run,
    nudge() {
      if (now() - lastStartedAt >= gapMs) run();
    },
    stop() {
      stopped = true;
      if (retry !== null) clearTimeout(retry);
      retry = null;
    },
  };
}

/**
 * The hub Macs Paseo's runtime has online right now, as one sorted string (a stable snapshot):
 * it changes when one of them connects or drops, the relay signal `GrouponHubSync` reads.
 */
export function useOnlineServerIds(serverIds: readonly string[]): string {
  const runtime = getHostRuntimeStore();
  const read = useCallback(
    () =>
      serverIds
        .filter((serverId) => isHostRuntimeConnected(runtime.getSnapshot(serverId)))
        .sort()
        .join(","),
    [runtime, serverIds],
  );
  return useSyncExternalStore((onChange) => runtime.subscribeAll(onChange), read, read);
}

const EMPTY_SERVER_IDS: readonly string[] = [];

function hubServerIds(machines: readonly HubMachineView[]): readonly string[] {
  const ids = machines.flatMap((view) => (view.serverId ? [view.serverId] : []));
  return ids.length > 0 ? ids : EMPTY_SERVER_IDS;
}

/**
 * Mounted once behind the gate: reads the hub once the host registry has loaded, then keeps the
 * list current while the window is open (the schedule in this file's header).
 */
export function GrouponHubSync() {
  const ready = useHostRegistryStatus() === "ready";
  const machines = useHubMachinesStore((state) => state.machines);
  const [serverIds, setServerIds] = useState(EMPTY_SERVER_IDS);
  const online = useOnlineServerIds(serverIds);
  const [resync] = useState(() =>
    createHubResync({ sync: () => useHubMachinesStore.getState().syncOrThrow() }),
  );

  // Only a change in which Macs the hub names re-subscribes the relay signal, not every read.
  useEffect(() => {
    const next = hubServerIds(machines);
    setServerIds((current) => (current.join(",") === next.join(",") ? current : next));
  }, [machines]);

  useEffect(() => () => resync.stop(), [resync]);
  useEffect(() => {
    if (ready) resync.syncNow();
  }, [ready, resync]);
  useEffect(() => {
    if (!ready) return;
    return subscribeHubPush((event) => {
      if (event.kind === "resync" || (event.type === "DESK_RELAY" && event.change === "machines"))
        resync.syncNow();
    });
  }, [ready, resync]);
  useEffect(() => {
    if (ready) resync.nudge();
  }, [ready, online, resync]);
  return null;
}
