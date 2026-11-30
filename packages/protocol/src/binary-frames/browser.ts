// Added for Groupon Desk (fork of Paseo, Apache-2.0): the binary frame a viewer of a daemon-hosted browser tab receives, one picture of the page per frame.
import { asUint8Array } from "./terminal.js";

/**
 * One opcode, above the terminal (0x01-0x05) and file transfer (0x10-0x12) ranges:
 * `[0x20][slot][header length, u16 big-endian][header JSON][image bytes]`.
 * The slot is the one `browser.stream.subscribe.response` named, so a client routes a frame to
 * its stream the way terminal output finds its terminal.
 */
export const BrowserStreamOpcode = {
  Frame: 0x20,
} as const;

export type BrowserStreamOpcode = (typeof BrowserStreamOpcode)[keyof typeof BrowserStreamOpcode];

export interface BrowserFrameHeader {
  /** Increases by one per frame of a stream; the viewer acknowledges it (`browser.stream.ack`). */
  seq: number;
  /** The picture's size in pixels. */
  width: number;
  height: number;
  /** The page's viewport in CSS pixels, the space input coordinates are in. */
  deviceWidth: number;
  deviceHeight: number;
  deviceScaleFactor: number;
  format: "jpeg" | "png";
  /** Page zoom and the scroll position, as Chromium reports them with the frame. */
  pageScaleFactor?: number;
  scrollOffsetX?: number;
  scrollOffsetY?: number;
  /** Milliseconds since the epoch, when the daemon received the picture. */
  timestamp?: number;
}

export interface BrowserStreamFrame {
  opcode: BrowserStreamOpcode;
  slot: number;
  header: BrowserFrameHeader;
  image: Uint8Array;
}

const MAX_HEADER_BYTES = 0xffff;

export function encodeBrowserFrame(input: {
  slot: number;
  header: BrowserFrameHeader;
  image: Uint8Array | ArrayBuffer;
}): Uint8Array {
  const header = new TextEncoder().encode(JSON.stringify(input.header));
  if (header.byteLength > MAX_HEADER_BYTES) {
    throw new Error(`Browser frame header too large: ${header.byteLength} bytes`);
  }
  const image = asUint8Array(input.image) ?? new Uint8Array(0);
  const bytes = new Uint8Array(4 + header.byteLength + image.byteLength);
  bytes[0] = BrowserStreamOpcode.Frame;
  bytes[1] = input.slot & 0xff;
  bytes[2] = (header.byteLength >> 8) & 0xff;
  bytes[3] = header.byteLength & 0xff;
  bytes.set(header, 4);
  bytes.set(image, 4 + header.byteLength);
  return bytes;
}

export function decodeBrowserFrame(bytes: Uint8Array): BrowserStreamFrame | null {
  if (bytes.byteLength < 4 || bytes[0] !== BrowserStreamOpcode.Frame) {
    return null;
  }
  const headerLength = (bytes[2] << 8) | bytes[3];
  if (bytes.byteLength < 4 + headerLength) {
    return null;
  }
  const header = parseHeader(bytes.subarray(4, 4 + headerLength));
  if (!header) {
    return null;
  }
  return {
    opcode: BrowserStreamOpcode.Frame,
    slot: bytes[1],
    header,
    image: bytes.subarray(4 + headerLength),
  };
}

function parseHeader(bytes: Uint8Array): BrowserFrameHeader | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  const seq = record.seq;
  const width = record.width;
  const height = record.height;
  const deviceWidth = record.deviceWidth;
  const deviceHeight = record.deviceHeight;
  const deviceScaleFactor = record.deviceScaleFactor;
  const format = record.format;
  if (
    !isNonNegativeInteger(seq) ||
    !isPositiveNumber(width) ||
    !isPositiveNumber(height) ||
    !isPositiveNumber(deviceWidth) ||
    !isPositiveNumber(deviceHeight) ||
    !isPositiveNumber(deviceScaleFactor) ||
    (format !== "jpeg" && format !== "png")
  ) {
    return null;
  }
  const header: BrowserFrameHeader = {
    seq,
    width,
    height,
    deviceWidth,
    deviceHeight,
    deviceScaleFactor,
    format,
  };
  if (isPositiveNumber(record.pageScaleFactor)) header.pageScaleFactor = record.pageScaleFactor;
  if (typeof record.scrollOffsetX === "number") header.scrollOffsetX = record.scrollOffsetX;
  if (typeof record.scrollOffsetY === "number") header.scrollOffsetY = record.scrollOffsetY;
  if (typeof record.timestamp === "number") header.timestamp = record.timestamp;
  return header;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}
