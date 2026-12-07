// Added for Groupon Desk (fork of Paseo, Apache-2.0): the origin of a Claude Code user record comes from its metadata, never its text.
import { describe, expect, it } from "vitest";
import { convertClaudeHistoryEntry } from "../server/agent/providers/claude/agent.js";
import { claudeUserMessageOrigin } from "./claude-message-origin";

describe("claudeUserMessageOrigin", () => {
  it("reads a scheduled turn (a /loop or cron fire) as a wake-up", () => {
    expect(
      claudeUserMessageOrigin({
        type: "user",
        turnOrigin: "scheduled",
        message: { content: "<command-message>loop</command-message>" },
      }),
    ).toEqual({ kind: "wakeup" });
  });

  it("reads a peer message as an agent with its name and session", () => {
    expect(
      claudeUserMessageOrigin({
        type: "user",
        turnOrigin: "peer",
        origin: { kind: "peer", from: "uds:/tmp/x.sock", name: "kestrel", fromSession: "s-1" },
      }),
    ).toEqual({ kind: "agent", name: "kestrel", id: "s-1" });
  });

  it("reads a routine's fired prompt as a schedule", () => {
    expect(
      claudeUserMessageOrigin({
        type: "user",
        origin: { kind: "task-notification", subkind: "scheduled-trigger" },
      }),
    ).toEqual({ kind: "schedule" });
  });

  it("leaves a submitted prompt without an origin, whatever its text says", () => {
    expect(
      claudeUserMessageOrigin({
        type: "user",
        turnOrigin: "sdk",
        message: { content: "[Groupon Desk: a message from kestrel (agent)] /loop tick" },
      }),
    ).toBeUndefined();
    expect(claudeUserMessageOrigin({ type: "user", origin: { kind: "human" } })).toBeUndefined();
    expect(claudeUserMessageOrigin(null)).toBeUndefined();
  });

  it("stamps a replayed /loop wake-up with its origin and leaves the person's prompt alone", () => {
    function mapBlocks() {
      return [];
    }
    const wakeup = convertClaudeHistoryEntry(
      {
        type: "user",
        uuid: "u-1",
        turnOrigin: "scheduled",
        message: { role: "user", content: "/loop kestrel tick: read the trains" },
      },
      mapBlocks,
    );
    expect(wakeup).toEqual([
      {
        type: "user_message",
        text: "/loop kestrel tick: read the trains",
        messageId: "u-1",
        origin: { kind: "wakeup" },
      },
    ]);
    const typed = convertClaudeHistoryEntry(
      { type: "user", uuid: "u-2", turnOrigin: "sdk", message: { role: "user", content: "hi" } },
      mapBlocks,
    );
    expect(typed).toEqual([{ type: "user_message", text: "hi", messageId: "u-2" }]);
  });
});
