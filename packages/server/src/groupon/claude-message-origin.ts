// Added for Groupon Desk (fork of Paseo, Apache-2.0): the origin of a user message Claude Code put into a session itself (a /loop or cron wake-up, another session's message), read from the record's own metadata, never from its text.
import type { UserMessageOrigin } from "@getpaseo/protocol/agent-types";

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

/**
 * What put this Claude Code user record into the session, or undefined for a prompt the person
 * (or Paseo on their behalf) submitted. Reads the SDK message's `origin` and the transcript row's
 * `turnOrigin`: a scheduled turn (ScheduleWakeup, CronCreate, /loop) is a wake-up, a peer message
 * names its sender, a routine's fired prompt is a schedule.
 */
export function claudeUserMessageOrigin(entry: unknown): UserMessageOrigin | undefined {
  const row = record(entry);
  if (!row) return undefined;
  const origin = record(row.origin);
  if (origin?.kind === "peer") {
    const name = text(origin.name);
    const id = text(origin.fromSession);
    return { kind: "agent", ...(name ? { name } : {}), ...(id ? { id } : {}) };
  }
  if (origin?.kind === "task-notification" && origin.subkind === "scheduled-trigger") {
    return { kind: "schedule" };
  }
  if (row.turnOrigin === "scheduled") return { kind: "wakeup" };
  if (row.turnOrigin === "peer") return { kind: "agent" };
  return undefined;
}
