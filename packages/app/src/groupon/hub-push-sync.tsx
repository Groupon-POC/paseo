// Added for Groupon Desk (fork of Paseo, Apache-2.0): the window's reads of Core follow the hub's push socket, never a timer.

/**
 * Wires the push socket (`hub-push.ts`) into the window: one socket per signed-in person while the
 * window runs, and every read of Core follows it. Tomas Zaruba's decision of 2026-11-30: push on
 * change instead of polling; Core publishes a frame for every stored change and the window reads
 * that one thing again.
 *
 * Responsibilities:
 * - `GrouponHubPush`: opens the socket once the person is signed in to a Core with a realtime
 *   server, closes it on sign-out or on a switch to another Core
 * - Every change makes the react-query reads `hubPushQueryKeys` names stale, so the mounted ones
 *   read again
 * - `subscribeHubPush` and `useHubPushRead`: a read that is no react-query query (the Share sheet,
 *   "Shared with me", a shared chat, the hub's Macs) runs once when it mounts and again on each
 *   change it names and on every `resync`
 *
 * Constraints:
 * - No timer reads Core here: a read that failed in a way worth retrying (`core-backoff.ts`) is
 *   asked again after the back-off, and only then; any other failure waits for the next change
 * - Two changes during one read make one more read, never two
 */

import { useEffect, useRef } from "react";
import { queryClient } from "@/data/query-client";
import { Backoff, retryableFailure } from "./core-backoff";
import { realtimeUrlFor } from "./environments";
import { HUB_PUSH_TICKET_PATH, HubPush, hubPushQueryKeys, type HubPushEvent } from "./hub-push";
import { grouponSend, useGrouponStore } from "./session";

type HubPushListener = (event: HubPushEvent) => void;

const listeners = new Set<HubPushListener>();

/** Hear every change and every `resync` the socket delivers; returns the unsubscribe. */
export function subscribeHubPush(listener: HubPushListener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** One event from the socket to the window: the stale react-query reads, then every listener. */
export function deliverHubPush(event: HubPushEvent): void {
  for (const key of hubPushQueryKeys(event)) void queryClient.invalidateQueries({ queryKey: key });
  for (const listener of listeners) listener(event);
}

/** The push socket of the signed-in person; renders nothing. */
export function GrouponHubPush() {
  const coreUrl = useGrouponStore((state) => (state.status === "ready" ? state.coreUrl : null));
  const userId = useGrouponStore((state) => state.identity?.userId ?? null);
  useEffect(() => {
    if (coreUrl === null || userId === null) return;
    const realtimeUrl = realtimeUrlFor(coreUrl);
    if (realtimeUrl === null) return;
    const push = new HubPush({
      realtimeUrl,
      ticket: async () =>
        (await grouponSend<{ ticket: string }>(HUB_PUSH_TICKET_PATH, "POST", {})).ticket,
      open: (url, protocols) => new WebSocket(url, protocols),
      onEvent: deliverHubPush,
      log: (line) => console.warn(line),
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    });
    push.start();
    return () => push.stop();
  }, [coreUrl, userId]);
  return null;
}

export interface HubPushRead {
  /** Off while the screen cannot read yet (signed out); a read starts when it turns on. */
  enabled: boolean;
  /** Read at once when it turns on (the default); off when the screen has just read it itself. */
  readOnStart?: boolean;
  read(): Promise<void>;
  /** Whether a change concerns this read; a `resync` always does. */
  wants(change: Extract<HubPushEvent, { kind: "change" }>): boolean;
  onError?(error: unknown): void;
}

/**
 * Run `read` once when enabled, then on each change it wants and each `resync`. Reads never
 * overlap; a change during a read makes one more. A retryable failure is asked again after the
 * back-off.
 */
export function useHubPushRead(options: HubPushRead): void {
  const latest = useRef(options);
  latest.current = options;
  const { enabled, readOnStart = true } = options;
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let inFlight = false;
    let again = false;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const backoff = new Backoff();
    const run = async (): Promise<void> => {
      if (stopped) return;
      if (inFlight || retry !== null) {
        again = again || inFlight;
        return;
      }
      inFlight = true;
      try {
        await latest.current.read();
        backoff.succeed();
      } catch (error) {
        if (!stopped) latest.current.onError?.(error);
        const failure = retryableFailure(error);
        if (failure && !stopped) {
          retry = setTimeout(() => {
            retry = null;
            void run();
          }, backoff.fail(failure.retryAfterMs));
        }
      } finally {
        inFlight = false;
      }
      if (again && !stopped) {
        again = false;
        void run();
      }
    };
    const unsubscribe = subscribeHubPush((event) => {
      if (event.kind === "resync" || latest.current.wants(event)) void run();
    });
    if (readOnStart) void run();
    return () => {
      stopped = true;
      unsubscribe();
      if (retry !== null) clearTimeout(retry);
    };
  }, [enabled, readOnStart]);
}
