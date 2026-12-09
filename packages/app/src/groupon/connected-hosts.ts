// Added for Groupon Desk (fork of Paseo, Apache-2.0): which of a set of hosts the window is connected to now, for the sidebar's status dots.

import { useMemo } from "react";
import {
  useHostRuntimeConnectionStatuses,
  type HostRuntimeConnectionStatus,
} from "@/runtime/host-runtime";

/** The hosts whose connection is online; any other state (connecting, offline, error) is not connected. Pure. */
export function connectedServerIdsOf(
  statuses: ReadonlyMap<string, HostRuntimeConnectionStatus>,
): ReadonlySet<string> {
  const connected = new Set<string>();
  for (const [serverId, status] of statuses) {
    if (status === "online") connected.add(serverId);
  }
  return connected;
}

/** The hosts among `serverIds` the window is connected to now; re-renders only when one changes. */
export function useConnectedServerIds(serverIds: readonly string[]): ReadonlySet<string> {
  const statuses = useHostRuntimeConnectionStatuses(serverIds);
  return useMemo(() => connectedServerIdsOf(statuses), [statuses]);
}
