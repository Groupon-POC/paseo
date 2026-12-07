// Added for Groupon Desk (fork of Paseo, Apache-2.0): the chat's look of a user message another agent or a schedule sent (a framed bubble under a header and a badge) and of a wake-up (one muted line that opens to the prompt).
import { AlarmClock, Bot, CalendarClock, ChevronDown, ChevronRight } from "lucide-react-native";
import { memo, useCallback, useMemo, useState } from "react";
import { Text, View } from "react-native";
import type { UserMessageOrigin } from "@getpaseo/protocol/agent-types";
import { PressHighlight } from "@/components/ui/press-highlight";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import type { Theme } from "@/styles/theme";
import { originLook, type OriginLook } from "./message-origin-model";
import { GROUPON_ORIGIN } from "./strings";

const ThemedBot = withUnistyles(Bot, (theme: Theme) => ({ color: theme.colors.foregroundMuted }));
const ThemedCalendar = withUnistyles(CalendarClock, (theme: Theme) => ({
  color: theme.colors.foregroundMuted,
}));
const ThemedAlarm = withUnistyles(AlarmClock, (theme: Theme) => ({
  color: theme.colors.foregroundExtraMuted,
}));
const ThemedChevronDown = withUnistyles(ChevronDown, (theme: Theme) => ({
  color: theme.colors.foregroundExtraMuted,
}));
const ThemedChevronRight = withUnistyles(ChevronRight, (theme: Theme) => ({
  color: theme.colors.foregroundExtraMuted,
}));

/** The header above a framed bubble: an icon, "from <title>" or "schedule <name>", and the badge. */
export const OriginHeader = memo(function OriginHeader({
  look,
}: {
  look: Extract<OriginLook, { kind: "agent" | "schedule" }>;
}) {
  return (
    <View
      style={originStyles.header}
      accessibilityLabel={look.accessibilityLabel}
      testID={`message-origin-${look.kind}`}
    >
      {look.kind === "agent" ? <ThemedBot size={12} /> : <ThemedCalendar size={12} />}
      <Text style={originStyles.headerText} numberOfLines={1}>
        {look.header}
      </Text>
      <View style={originStyles.badge}>
        <Text style={originStyles.badgeText}>{look.badge}</Text>
      </View>
    </View>
  );
});

/** A wake-up: "tick fired 17:11", muted; a press opens the prompt the schedule re-fired. */
export const WakeupMessage = memo(function WakeupMessage({
  line,
  text,
}: {
  line: string;
  text: string;
}) {
  const [open, setOpen] = useState(false);
  const toggle = useCallback(() => setOpen((value) => !value), []);
  const accessibilityState = useMemo(() => ({ expanded: open }), [open]);
  return (
    <View style={originStyles.wakeup} testID="message-origin-wakeup">
      <PressHighlight
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={accessibilityState}
        accessibilityLabel={open ? GROUPON_ORIGIN.hidePrompt : GROUPON_ORIGIN.showPrompt}
        style={originStyles.wakeupRow}
      >
        <ThemedAlarm size={12} />
        <Text style={originStyles.wakeupText} numberOfLines={1}>
          {line}
        </Text>
        {open ? <ThemedChevronDown size={12} /> : <ThemedChevronRight size={12} />}
      </PressHighlight>
      {open ? (
        <Text selectable style={originStyles.wakeupPrompt} testID="message-origin-wakeup-prompt">
          {text}
        </Text>
      ) : null}
    </View>
  );
});

/** How the chat draws a user message by its origin: framed (agent, schedule), one wake-up line, or as before. */
export interface MessageOriginBubble {
  framed: Extract<OriginLook, { kind: "agent" | "schedule" }> | null;
  wakeupLine: string | null;
}

export function useMessageOrigin(
  origin: UserMessageOrigin | undefined,
  timestamp: number,
): MessageOriginBubble {
  return useMemo(() => {
    const look = originLook(origin, new Date(timestamp));
    if (!look) return { framed: null, wakeupLine: null };
    return look.kind === "wakeup"
      ? { framed: null, wakeupLine: look.line }
      : { framed: look, wakeupLine: null };
  }, [origin, timestamp]);
}

/** A compact preview's badge for the last message (agent, schedule, wake-up). */
export const OriginBadge = memo(function OriginBadge({ label }: { label: string }) {
  return (
    <View style={originStyles.badge} testID="message-origin-badge">
      <Text style={originStyles.badgeText}>{label}</Text>
    </View>
  );
});

/**
 * Another agent's or a schedule's message: on the left, in the theme's other-agent tint
 * (`agentMessage`, `agentMessageBorder`) with a bar of that border down its left edge. The person's
 * own bubble keeps Paseo's `surface3`.
 */
export const originStyles = StyleSheet.create((theme) => ({
  framedBubble: {
    backgroundColor: theme.colors.agentMessage,
    borderWidth: 1,
    borderColor: theme.colors.agentMessageBorder,
    borderLeftWidth: 3,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    alignSelf: "flex-start",
    maxWidth: "100%",
    marginBottom: theme.spacing[1],
  },
  headerText: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.medium,
    flexShrink: 1,
  },
  badge: {
    paddingHorizontal: theme.spacing[1.5],
    paddingVertical: theme.spacing[0.5],
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.agentMessage,
    borderWidth: 1,
    borderColor: theme.colors.agentMessageBorder,
  },
  badgeText: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.medium,
  },
  wakeup: {
    alignSelf: "stretch",
    paddingVertical: theme.spacing[1],
  },
  wakeupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    alignSelf: "flex-start",
  },
  wakeupText: {
    color: theme.colors.foregroundExtraMuted,
    fontSize: theme.fontSize.sm,
  },
  wakeupPrompt: {
    marginTop: theme.spacing[1],
    paddingLeft: theme.spacing[4],
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
}));
