// Groupon Desk (fork of Paseo, Apache-2.0)
import { describe, expect, it } from "vitest";
import {
  HOST_OFFLINE_NOTICE_DELAY_MS,
  isHostOfflineNoticeDue,
  shouldQueueWhileHostOffline,
} from "./host-offline";

describe("isHostOfflineNoticeDue", () => {
  const since = 1_000_000;

  it("stays quiet while the Mac is connecting at a cold start", () => {
    expect(isHostOfflineNoticeDue({ connected: false, unavailableSince: since, now: since })).toBe(
      false,
    );
    expect(
      isHostOfflineNoticeDue({
        connected: false,
        unavailableSince: since,
        now: since + HOST_OFFLINE_NOTICE_DELAY_MS - 1,
      }),
    ).toBe(false);
  });

  it("speaks once the Mac has been away for the whole delay", () => {
    expect(
      isHostOfflineNoticeDue({
        connected: false,
        unavailableSince: since,
        now: since + HOST_OFFLINE_NOTICE_DELAY_MS,
      }),
    ).toBe(true);
  });

  it("never speaks for a connected Mac or one the window does not know yet", () => {
    expect(
      isHostOfflineNoticeDue({
        connected: true,
        unavailableSince: since,
        now: since + HOST_OFFLINE_NOTICE_DELAY_MS * 10,
      }),
    ).toBe(false);
    expect(
      isHostOfflineNoticeDue({ connected: false, unavailableSince: null, now: Number.MAX_VALUE }),
    ).toBe(false);
  });
});

describe("shouldQueueWhileHostOffline", () => {
  it("queues a message to an existing agent whose Mac is not connected", () => {
    expect(
      shouldQueueWhileHostOffline({ connected: false, hasAgent: true, parentManagedSubmit: false }),
    ).toBe(true);
  });

  it("sends at once when the Mac is connected", () => {
    expect(
      shouldQueueWhileHostOffline({ connected: true, hasAgent: true, parentManagedSubmit: false }),
    ).toBe(false);
  });

  it("leaves a new chat and a parent-managed submit to their own failure mode", () => {
    expect(
      shouldQueueWhileHostOffline({
        connected: false,
        hasAgent: false,
        parentManagedSubmit: false,
      }),
    ).toBe(false);
    expect(
      shouldQueueWhileHostOffline({ connected: false, hasAgent: true, parentManagedSubmit: true }),
    ).toBe(false);
  });
});
