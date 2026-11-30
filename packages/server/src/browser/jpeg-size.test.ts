// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests of the JPEG size reader.
import { describe, expect, test } from "vitest";
import { readJpegSize } from "./jpeg-size.js";

function jpegWithSize(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    // APP0 segment, 16 bytes of length, skipped.
    0xff,
    0xe0,
    0x00,
    0x10,
    0x4a,
    0x46,
    0x49,
    0x46,
    0x00,
    0x01,
    0x01,
    0x00,
    0x00,
    0x48,
    0x00,
    0x48,
    0x00,
    0x00,
    // SOF0: length 17, precision 8, height, width, 3 components.
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x03,
    0x01,
    0x22,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
    0xff,
    0xd9,
  ]);
}

describe("readJpegSize", () => {
  test("reads the size from the start-of-frame marker", () => {
    expect(readJpegSize(jpegWithSize(1280, 800))).toEqual({ width: 1280, height: 800 });
    expect(readJpegSize(jpegWithSize(2560, 1600))).toEqual({ width: 2560, height: 1600 });
  });

  test("answers null for bytes that are not a JPEG", () => {
    expect(readJpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(readJpegSize(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))).toBeNull();
    expect(readJpegSize(new Uint8Array(0))).toBeNull();
  });
});
