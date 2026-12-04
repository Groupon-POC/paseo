// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests for New chat's slow Macs.

/**
 * Covers: groupon/new-chat-store.ts
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SLOW_MAC_TTL_MS } from "./new-chat-host-model";
import { useNewChatStore } from "./new-chat-store";

describe("useNewChatStore slow Macs", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useNewChatStore.setState({ slowUntil: {} });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps a Mac slow until it answers", () => {
    useNewChatStore.getState().markSlow("remote");
    expect(Object.keys(useNewChatStore.getState().slowUntil)).toEqual(["remote"]);
    useNewChatStore.getState().markAnswered("remote");
    expect(useNewChatStore.getState().slowUntil).toEqual({});
  });

  it("drops the mark once it runs out", () => {
    useNewChatStore.getState().markSlow("remote");
    vi.advanceTimersByTime(SLOW_MAC_TTL_MS - 1);
    expect(Object.keys(useNewChatStore.getState().slowUntil)).toEqual(["remote"]);
    vi.advanceTimersByTime(1);
    expect(useNewChatStore.getState().slowUntil).toEqual({});
  });

  it("restarts the mark when the Mac misses the deadline again", () => {
    useNewChatStore.getState().markSlow("remote");
    vi.advanceTimersByTime(SLOW_MAC_TTL_MS - 1);
    useNewChatStore.getState().markSlow("remote");
    vi.advanceTimersByTime(SLOW_MAC_TTL_MS - 1);
    expect(Object.keys(useNewChatStore.getState().slowUntil)).toEqual(["remote"]);
  });
});
