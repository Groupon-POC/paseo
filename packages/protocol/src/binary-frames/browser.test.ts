// Added for Groupon Desk (fork of Paseo, Apache-2.0).
import { describe, expect, test } from "vitest";
import { decodeBrowserFrame, encodeBrowserFrame, type BrowserFrameHeader } from "./browser.js";
import { decodeBinaryFrame } from "./demux.js";
import { decodeTerminalStreamFrame } from "./terminal.js";

const header: BrowserFrameHeader = {
  seq: 7,
  width: 1280,
  height: 800,
  deviceWidth: 640,
  deviceHeight: 400,
  deviceScaleFactor: 2,
  format: "jpeg",
  pageScaleFactor: 1,
  scrollOffsetX: 0,
  scrollOffsetY: 120,
  timestamp: 1764510000000,
};

describe("browser stream frames", () => {
  test("a frame round-trips its slot, header and image bytes", () => {
    const image = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const bytes = encodeBrowserFrame({ slot: 42, header, image });
    expect(bytes[0]).toBe(0x20);
    const decoded = decodeBrowserFrame(bytes);
    expect(decoded).not.toBeNull();
    expect(decoded?.slot).toBe(42);
    expect(decoded?.header).toEqual(header);
    expect(Array.from(decoded?.image ?? [])).toEqual(Array.from(image));
  });

  test("the demux routes a browser frame and never mistakes it for a terminal frame", () => {
    const bytes = encodeBrowserFrame({ slot: 3, header, image: new Uint8Array([9]) });
    const frame = decodeBinaryFrame(bytes);
    expect(frame?.kind).toBe("browser");
    expect(decodeTerminalStreamFrame(bytes)).toBeNull();
  });

  test("a truncated or malformed header is refused", () => {
    const bytes = encodeBrowserFrame({ slot: 1, header, image: new Uint8Array([1, 2]) });
    expect(decodeBrowserFrame(bytes.subarray(0, 10))).toBeNull();
    const broken = new Uint8Array(bytes);
    broken[4] = 0x7b; // "{" stays, but the next byte breaks the JSON
    broken[5] = 0x00;
    expect(decodeBrowserFrame(broken)).toBeNull();
    const missingFields = encodeBrowserFrame({
      slot: 1,
      header: { ...header, format: "gif" as "jpeg" },
      image: new Uint8Array(0),
    });
    expect(decodeBrowserFrame(missingFields)).toBeNull();
  });

  test("a header over 64 KiB is refused at encode time", () => {
    expect(() =>
      encodeBrowserFrame({
        slot: 0,
        header: { ...header, timestamp: Number("1".repeat(70000)) },
        image: new Uint8Array(0),
      }),
    ).not.toThrow(); // Number collapses; the real guard is the byte length below
    const huge = { ...header } as BrowserFrameHeader & { note?: string };
    huge.note = "x".repeat(70000);
    expect(() => encodeBrowserFrame({ slot: 0, header: huge, image: new Uint8Array(0) })).toThrow(
      /too large/,
    );
  });
});
