// Added for Groupon Desk (fork of Paseo, Apache-2.0): a user message's origin on the wire, a later kind, and a peer without one.
import { describe, expect, it } from "vitest";
import {
  AgentStreamEventPayloadSchema,
  SendAgentMessageRequestSchema,
  UserMessageOriginSchema,
} from "./messages";

const origin = { kind: "agent", name: "kestrel", id: "session-7" };

describe("user message origin", () => {
  it("keeps the origin a sender names on send_agent_message_request", () => {
    const parsed = SendAgentMessageRequestSchema.parse({
      type: "send_agent_message_request",
      requestId: "request-1",
      agentId: "agent-1",
      text: "the train is green",
      origin,
    });
    expect(parsed.origin).toEqual(origin);
  });

  it("still takes a request with no origin", () => {
    const parsed = SendAgentMessageRequestSchema.parse({
      type: "send_agent_message_request",
      requestId: "request-2",
      agentId: "agent-1",
      text: "old client",
    });
    expect(parsed.origin).toBeUndefined();
  });

  it("takes a kind it does not know yet, and refuses an empty one", () => {
    expect(UserMessageOriginSchema.parse({ kind: "webhook" })).toEqual({ kind: "webhook" });
    expect(UserMessageOriginSchema.safeParse({ kind: "" }).success).toBe(false);
  });

  it("keeps the origin on the timeline's user_message", () => {
    const parsed = AgentStreamEventPayloadSchema.parse({
      type: "timeline",
      provider: "claude",
      item: { type: "user_message", text: "tick", origin: { kind: "wakeup" } },
    });
    expect(parsed.type === "timeline" && parsed.item).toEqual({
      type: "user_message",
      text: "tick",
      origin: { kind: "wakeup" },
    });
  });

  it("passes the generated outbound validator with the origin intact", async () => {
    const { validateWSOutboundMessage } = await import("./validation/ws-outbound.js");
    const result = validateWSOutboundMessage({
      type: "session",
      message: {
        type: "agent_stream",
        payload: {
          agentId: "agent-1",
          event: {
            type: "timeline",
            provider: "claude",
            item: { type: "user_message", text: "hi", origin },
          },
          timestamp: "2026-12-07T18:00:00.000Z",
          seq: 1,
        },
      },
    });
    expect(result.success).toBe(true);
    if (!result.success || result.data.type !== "session") return;
    const sent = result.data.message;
    expect(
      sent.type === "agent_stream" &&
        sent.payload.event.type === "timeline" &&
        sent.payload.event.item.type === "user_message"
        ? sent.payload.event.item.origin
        : null,
    ).toEqual(origin);
  });
});
