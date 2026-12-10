// Groupon Desk (fork of Paseo, Apache-2.0): a Mac that is not connected. The notice waits until
// the Mac has been away for a while, and a message to one of its chats waits in the queue.
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  getHostRuntimeConnectionStatusSince,
  getHostRuntimeStore,
  useHostRuntimeIsConnected,
} from "@/runtime/host-runtime";

/**
 * How long a Mac stays unreachable before the window says so. A cold start and every wake of a
 * phone take a second or two to connect, and a notice shown for those reads as an outage.
 */
export const HOST_OFFLINE_NOTICE_DELAY_MS = 15_000;

export function isHostOfflineNoticeDue(input: {
  connected: boolean;
  /** When the Mac stopped being reachable (or the window started trying), or null if unknown. */
  unavailableSince: number | null;
  now: number;
}): boolean {
  if (input.connected || input.unavailableSince === null) return false;
  return input.now - input.unavailableSince >= HOST_OFFLINE_NOTICE_DELAY_MS;
}

/** True once the Mac has been unreachable for `HOST_OFFLINE_NOTICE_DELAY_MS` without a break. */
export function useHostOfflineNoticeDue(serverId: string): boolean {
  const connected = useHostRuntimeIsConnected(serverId);
  const unavailableSince = useSyncExternalStore(
    (onStoreChange) => getHostRuntimeStore().subscribe(serverId, onStoreChange),
    () => getHostRuntimeConnectionStatusSince(serverId),
    () => getHostRuntimeConnectionStatusSince(serverId),
  );
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (connected || unavailableSince === null) return;
    const remaining = unavailableSince + HOST_OFFLINE_NOTICE_DELAY_MS - Date.now();
    if (remaining <= 0) {
      setNow(Date.now());
      return;
    }
    const timer = setTimeout(() => setNow(Date.now()), remaining);
    return () => clearTimeout(timer);
  }, [connected, unavailableSince]);
  return isHostOfflineNoticeDue({ connected, unavailableSince, now });
}

/**
 * A message to an agent whose Mac is not connected joins the agent's queue instead of failing:
 * the window sends it once the Mac is back and the agent is idle (`drainQueuedAgentMessage`). A
 * parent-managed submit (a new chat, which has no agent yet) keeps its own failure mode.
 */
export function shouldQueueWhileHostOffline(input: {
  connected: boolean;
  hasAgent: boolean;
  parentManagedSubmit: boolean;
}): boolean {
  return !input.connected && input.hasAgent && !input.parentManagedSubmit;
}
