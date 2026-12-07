// Added for Groupon Desk (fork of Paseo, Apache-2.0): browser tests for a user message's origin in the chat (the person, another agent, a schedule, a wake-up).

/**
 * Covers: packages/app/src/groupon/message-origin.tsx and message-origin-model.ts, composed the way
 * packages/app/src/components/message.tsx composes them.
 */

import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { UserMessageOrigin } from "@getpaseo/protocol/agent-types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { originBadge, originLook } from "./message-origin-model";

// message.tsx's import chain (the toast host) does not load under react-native-web, so the
// bubble below is the one message.tsx draws: the header, then the framed bubble or the wake-up.
import { StyleSheet, Text, View } from "react-native";
import { OriginHeader, originStyles, WakeupMessage } from "./message-origin";

function UserMessage({
  message,
  timestamp,
  origin,
}: {
  message: string;
  timestamp: number;
  origin?: UserMessageOrigin;
}) {
  const look = originLook(origin, new Date(timestamp));
  if (look?.kind === "wakeup") {
    return (
      <View testID="user-message">
        <WakeupMessage line={look.line} text={message} />
      </View>
    );
  }
  return (
    <View testID="user-message" style={testStyles.row}>
      {look ? <OriginHeader look={look} /> : null}
      <View
        style={[
          {
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 12,
            backgroundColor: "#2a2a2e",
          },
          look ? originStyles.framedBubble : null,
        ]}
      >
        <Text style={testStyles.text}>{message}</Text>
      </View>
    </View>
  );
}

const testStyles = StyleSheet.create({
  row: { alignItems: "flex-start", marginBottom: 12 },
  bubble: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#2a2a2e",
  },
  text: { color: "#e5e5e5" },
});

const AT = new Date(2026, 11, 7, 17, 11).getTime();
const queryClient = new QueryClient();
let root: Root | null = null;
let host: HTMLDivElement | null = null;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("React", React);
  host = document.createElement("div");
  host.style.cssText = "width:640px;padding:16px;display:flex;flex-direction:column;";
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

function renderMessages(rows: { text: string; origin?: UserMessageOrigin }[]) {
  act(() =>
    root?.render(
      <QueryClientProvider client={queryClient}>
        {rows.map((row) => (
          <UserMessage
            key={row.text}
            message={row.text}
            timestamp={AT}
            {...(row.origin ? { origin: row.origin } : {})}
          />
        ))}
      </QueryClientProvider>,
    ),
  );
}

const byTestId = (id: string) => host!.querySelectorAll(`[data-testid="${id}"]`);

describe("a user message's origin in the chat", () => {
  it("draws the person's own message, one with no origin and one of an unknown kind unchanged", () => {
    renderMessages([
      { text: "typed by the person", origin: { kind: "person" } },
      { text: "no origin" },
      { text: "a later kind", origin: { kind: "robot-from-the-future" } },
    ]);
    expect(byTestId("user-message")).toHaveLength(3);
    expect(byTestId("message-origin-agent")).toHaveLength(0);
    expect(byTestId("message-origin-schedule")).toHaveLength(0);
    expect(byTestId("message-origin-wakeup")).toHaveLength(0);
    expect(host!.textContent).toContain("a later kind");
  });

  it("frames another agent's message under 'from <title>' and an agent badge", () => {
    renderMessages([
      { text: "please review", origin: { kind: "agent", name: "Kestrel", id: "session-1" } },
    ]);
    const header = byTestId("message-origin-agent")[0];
    expect(header?.textContent).toBe("from Kestrelagent");
    expect(host!.textContent).toContain("please review");
  });

  it("frames a schedule's message under 'schedule <name>' and a schedule badge", () => {
    renderMessages([{ text: "nightly sweep", origin: { kind: "schedule", name: "nightly" } }]);
    expect(byTestId("message-origin-schedule")[0]?.textContent).toBe("schedule nightlyschedule");
  });

  it("collapses a wake-up to one line and opens it to the prompt", async () => {
    renderMessages([{ text: "/loop kestrel tick: read the trains", origin: { kind: "wakeup" } }]);
    const wakeup = byTestId("message-origin-wakeup")[0]!;
    expect(wakeup.textContent).toBe("tick fired 17:11");
    expect(byTestId("message-origin-wakeup-prompt")).toHaveLength(0);
    await act(async () => {
      (wakeup.querySelector('[role="button"]') as HTMLElement).click();
    });
    expect(byTestId("message-origin-wakeup-prompt")[0]?.textContent).toBe(
      "/loop kestrel tick: read the trains",
    );
  });

  it("shows the four variants together (screenshot)", async () => {
    renderMessages([
      { text: "Typed by the person: ship it." },
      {
        text: "[Groupon Desk: a message from Kestrel (agent)] PR is green, merge when ready.",
        origin: { kind: "agent", name: "Kestrel (agent)", id: "s-1" },
      },
      { text: "Nightly sweep of stale branches.", origin: { kind: "schedule", name: "nightly" } },
      { text: "/loop kestrel tick: read the trains", origin: { kind: "wakeup" } },
    ]);
    await page.screenshot({ path: "/tmp/enc-14707-message-origins.png" });
    expect(byTestId("user-message")).toHaveLength(4);
  });
});

describe("originLook and originBadge", () => {
  it("names each origin, and none for the person", () => {
    expect(originLook({ kind: "person" }, null)).toBeNull();
    expect(originLook(undefined, null)).toBeNull();
    expect(originLook({ kind: "agent" }, null)).toMatchObject({ header: "from another agent" });
    expect(originLook({ kind: "schedule" }, null)).toMatchObject({ header: "schedule" });
    expect(originLook({ kind: "wakeup" }, null)).toEqual({ kind: "wakeup", line: "wake-up fired" });
    expect(originBadge({ kind: "wakeup" })).toBe("wake-up");
    expect(originBadge({ kind: "agent", name: "x" })).toBe("agent");
    expect(originBadge({ kind: "person" })).toBeNull();
  });
});
