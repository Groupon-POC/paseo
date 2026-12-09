// Added for Groupon Desk (fork of Paseo, Apache-2.0): a browser frame as a data URI a phone's Image can show.
import type { RemoteBrowserFrame } from "./stream";

/**
 * Hermes has `btoa` but no Node `Buffer`: `Buffer.from(...)` threw on every frame and the phone's
 * browser tab stayed blank. Chunked like `file-panels/file/daemon-session.ts`, so a large frame never
 * spreads more arguments than the engine takes.
 */
function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

export function pictureUri(frame: Pick<RemoteBrowserFrame, "header" | "bytes">): string {
  const type = frame.header.format === "png" ? "image/png" : "image/jpeg";
  return `data:${type};base64,${bytesToBase64(frame.bytes)}`;
}
