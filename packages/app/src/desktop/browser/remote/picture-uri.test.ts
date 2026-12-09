// Added for Groupon Desk (fork of Paseo, Apache-2.0): a phone draws browser frames without Node's Buffer.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BrowserFrameHeader } from "@getpaseo/protocol/binary-frames/index";
import { pictureUri } from "./picture-uri";

afterEach(() => vi.unstubAllGlobals());

const header = { format: "jpeg" } as BrowserFrameHeader;

describe("pictureUri", () => {
  it("encodes a frame where there is no Buffer, as on Hermes", () => {
    vi.stubGlobal("Buffer", undefined);
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

    expect(pictureUri({ header, bytes })).toBe("data:image/jpeg;base64,/9j/4AAQ");
  });

  it("encodes a frame larger than one chunk byte for byte", () => {
    const bytes = new Uint8Array(0x8000 * 2 + 17).map((_, index) => index % 256);
    const encoded = pictureUri({ header: { ...header, format: "png" }, bytes });

    expect(encoded.startsWith("data:image/png;base64,")).toBe(true);
    const decoded = Uint8Array.from(atob(encoded.split(",")[1]), (char) => char.charCodeAt(0));
    expect(decoded).toEqual(bytes);
  });
});
