// Added for Groupon Desk (fork of Paseo, Apache-2.0): which Mac a chat with no project starts on.

import type { HostRuntimeConnectionStatus } from "@/runtime/host-runtime";

/** How long New chat waits for a Mac's "No project" before it counts the Mac slow and tries another. */
export const NEW_CHAT_DEADLINE_MS = 4_000;

/** How long a Mac stays slow after it missed the deadline, unless it answers sooner. */
export const SLOW_MAC_TTL_MS = 120_000;

const NO_SLOW_MACS: ReadonlySet<string> = new Set();

/**
 * The Macs New chat tries, in order: the Mac in use, then every other online Mac, each slow one
 * after every Mac that is not. "online" only means the socket is up, so a Mac that missed the
 * deadline is tried last. With no Mac online, the Mac in use alone.
 */
export function newChatServerIds(
  activeServerId: string | null,
  serverIds: readonly string[],
  statuses: ReadonlyMap<string, HostRuntimeConnectionStatus>,
  slowServerIds: ReadonlySet<string> = NO_SLOW_MACS,
): string[] {
  const preferred = activeServerId ?? serverIds[0] ?? "";
  const ordered = [preferred, ...serverIds.filter((serverId) => serverId !== preferred)];
  const online = ordered.filter((serverId) => statuses.get(serverId) === "online");
  if (online.length === 0) return preferred ? [preferred] : [];
  return [
    ...online.filter((serverId) => !slowServerIds.has(serverId)),
    ...online.filter((serverId) => slowServerIds.has(serverId)),
  ];
}

/** The first Mac New chat tries: one Mac down or slow must not block the others. */
export function newChatServerId(
  activeServerId: string | null,
  serverIds: readonly string[],
  statuses: ReadonlyMap<string, HostRuntimeConnectionStatus>,
  slowServerIds: ReadonlySet<string> = NO_SLOW_MACS,
): string {
  return newChatServerIds(activeServerId, serverIds, statuses, slowServerIds)[0] ?? "";
}

export class MacSlowError extends Error {
  constructor(readonly deadlineMs: number) {
    super(`No answer within ${deadlineMs} ms`);
    this.name = "MacSlowError";
  }
}

/** The request's answer, or `MacSlowError` once `deadlineMs` passes first; the request itself goes on. */
export function withinDeadline<T>(request: Promise<T>, deadlineMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new MacSlowError(deadlineMs)), deadlineMs);
  });
  return Promise.race([request, deadline]).finally(() => clearTimeout(timer));
}

export type NewChatStart<T> =
  | { kind: "opened"; serverId: string; project: T; slowServerId: string | null }
  | { kind: "slow"; slowServerId: string }
  | { kind: "noMac" }
  | { kind: "failed"; error: unknown };

/**
 * Asks each Mac in turn for its "No project" and opens on the first that answers in time. `open`
 * answers null for a Mac with no client. A Mac past the deadline is skipped; any other error stops.
 */
export async function startOnFirstAnsweringMac<T>(
  serverIds: readonly string[],
  open: (serverId: string) => Promise<T> | null,
): Promise<NewChatStart<T>> {
  let slowServerId: string | null = null;
  for (const serverId of serverIds) {
    const request = open(serverId);
    if (!request) continue;
    try {
      return { kind: "opened", serverId, project: await request, slowServerId };
    } catch (error) {
      if (!(error instanceof MacSlowError)) return { kind: "failed", error };
      slowServerId ??= serverId;
    }
  }
  return slowServerId ? { kind: "slow", slowServerId } : { kind: "noMac" };
}
