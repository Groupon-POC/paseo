// Added for Groupon Desk (fork of Paseo, Apache-2.0).
import { describe, expect, test, vi } from "vitest";
import {
  decodeBrowserFrame,
  encodeBrowserFrame,
  type BrowserFrameHeader,
} from "@getpaseo/protocol/binary-frames/index";
import { BrowserStreamRouter } from "./browser-stream-router.js";

const header: BrowserFrameHeader = {
  seq: 1,
  width: 200,
  height: 100,
  deviceWidth: 100,
  deviceHeight: 50,
  deviceScaleFactor: 2,
  format: "jpeg",
};

function frame(slot: number, seq = 1) {
  const decoded = decodeBrowserFrame(
    encodeBrowserFrame({ slot, header: { ...header, seq }, image: new Uint8Array([seq]) }),
  );
  if (!decoded) throw new Error("frame did not decode");
  return decoded;
}

describe("BrowserStreamRouter", () => {
  test("delivers a frame to the registrations of its slot only", () => {
    const router = new BrowserStreamRouter();
    const first = vi.fn();
    const second = vi.fn();
    router.attach("sub-1", "browser-1", 3, first);
    router.attach("sub-2", "browser-2", 4, second);
    router.handleFrame(frame(3, 7));
    expect(first).toHaveBeenCalledTimes(1);
    expect(first.mock.calls[0]?.[0]).toMatchObject({
      browserId: "browser-1",
      subscriptionId: "sub-1",
      header: { seq: 7 },
    });
    expect(second).not.toHaveBeenCalled();
  });

  test("a detached registration and cleared slots receive nothing", () => {
    const router = new BrowserStreamRouter();
    const receive = vi.fn();
    const detach = router.attach("sub-1", "browser-1", 3, receive);
    detach();
    router.handleFrame(frame(3));
    router.attach("sub-2", "browser-1", 3, receive);
    router.clearSlots();
    router.handleFrame(frame(3));
    expect(receive).not.toHaveBeenCalled();
  });
});
