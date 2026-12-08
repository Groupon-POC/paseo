// Added for Groupon Desk (fork of Paseo, Apache-2.0): what put a user message into the chat (another agent, a schedule, a wake-up) and how the chat draws it, pure.

/**
 * The owner's word of 2026-12-07: "when another AI inserts content here for you to read, why does
 * it not have a different colour or a frame?" The daemon records an `origin` on the user_message
 * where the message is created; the window draws a message another agent or a schedule sent framed
 * in the other-agent tint with a header and a badge, and a wake-up a schedule re-fires as one muted
 * line that opens to the prompt. A message with no origin, the person's own, or a kind this window
 * does not know is drawn as before.
 */

import type { UserMessageOrigin } from "@getpaseo/protocol/agent-types";
import { GROUPON_ORIGIN } from "./strings";

export type OriginLook =
  | { kind: "agent" | "schedule"; header: string; badge: string; accessibilityLabel: string }
  | { kind: "wakeup"; line: string };

function clock(at: Date): string {
  const hours = String(at.getHours()).padStart(2, "0");
  const minutes = String(at.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

/** The look of a message by its origin; null when it is drawn as the person's (or by its author). */
export function originLook(
  origin: UserMessageOrigin | null | undefined,
  timestamp: Date | null,
): OriginLook | null {
  if (!origin) return null;
  const name = origin.name?.trim() || null;
  switch (origin.kind) {
    case "agent": {
      const header = GROUPON_ORIGIN.fromAgent(name ?? GROUPON_ORIGIN.anotherAgent);
      return {
        kind: "agent",
        header,
        badge: GROUPON_ORIGIN.agentBadge,
        accessibilityLabel: GROUPON_ORIGIN.label(header),
      };
    }
    case "schedule": {
      const header = GROUPON_ORIGIN.schedule(name);
      return {
        kind: "schedule",
        header,
        badge: GROUPON_ORIGIN.scheduleBadge,
        accessibilityLabel: GROUPON_ORIGIN.label(header),
      };
    }
    case "wakeup":
      return {
        kind: "wakeup",
        line: timestamp ? GROUPON_ORIGIN.wakeupAt(clock(timestamp)) : GROUPON_ORIGIN.wakeup,
      };
    default:
      return null;
  }
}

/** The short badge a compact preview shows for the last message; null for the person's own. */
export function originBadge(origin: UserMessageOrigin | null | undefined): string | null {
  const look = originLook(origin, null);
  if (!look) return null;
  return look.kind === "wakeup" ? GROUPON_ORIGIN.wakeupBadge : look.badge;
}
