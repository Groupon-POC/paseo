// Added for Groupon Desk (fork of Paseo, Apache-2.0): how long the window waits on a daemon before it treats the host as unreachable; pure, no stores.

/** How long a connected daemon has to answer an archive or a project removal before it counts as unreachable. */
export const DAEMON_ANSWER_DEADLINE_MS = 15_000;

export type DaemonAnswer<T> = { kind: "answered"; value: T } | { kind: "silent" };

/**
 * The daemon's answer to a request, or `silent` when none came within the deadline. An error
 * within the deadline is rethrown: the caller asked only a host it was connected to, so an error is
 * the daemon's refusal or a connection that dropped under the request, and either is shown; the next
 * attempt finds the host offline and never asks.
 */
export async function awaitDaemonAnswer<T>(
  request: Promise<T>,
  deadlineMs: number = DAEMON_ANSWER_DEADLINE_MS,
): Promise<DaemonAnswer<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<DaemonAnswer<T>>((resolve) => {
    timer = setTimeout(() => resolve({ kind: "silent" }), deadlineMs);
  });
  const answer = request.then((value): DaemonAnswer<T> => ({ kind: "answered", value }));
  // An error that arrives after the deadline has nobody left to tell.
  answer.catch(() => undefined);
  try {
    return await Promise.race([answer, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** A workspace of a host's daemon, as the hub finds it: the daemon's ids and its folder. */
export interface UnreachedWorkspace {
  serverId: string;
  workspaceId: string;
  workspaceDirectory: string | null;
}
