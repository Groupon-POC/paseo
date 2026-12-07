// Newer Claude models write the words meant for the person as a thinking block whose signature
// declares the block's kind as "narration". Claude Code shows such a block as ordinary assistant
// text (and lists it in a frame's `narration_block_indexes`), so Paseo must too: rendered as
// reasoning, the reply disappears into the collapsed thought group.
//
// The signature is base64 of a protobuf message; the kind is the string at field 2 > field 1 >
// field 8. This is the same path Claude Code's own classifier reads. Any decoding failure means
// "not narration", so an unknown signature shape degrades to today's reasoning rendering.

const NARRATION_KIND = "narration";
const ENVELOPE_FIELD = 2;
const HEADER_FIELD = 1;
const KIND_FIELD = 8;
const WIRE_VARINT = 0;
const WIRE_FIXED64 = 1;
const WIRE_LENGTH_DELIMITED = 2;
const WIRE_FIXED32 = 5;
// The kind sits in the signature's first bytes; never decode a whole multi-kilobyte signature.
const SIGNATURE_PREFIX_CHARS = 256;

interface VarintRead {
  value: number;
  next: number;
}

function readVarint(bytes: Uint8Array, offset: number): VarintRead | null {
  let value = 0;
  let shift = 0;
  let cursor = offset;
  while (cursor < bytes.length && shift < 35) {
    const byte = bytes[cursor]!;
    value += (byte & 0x7f) * 2 ** shift;
    cursor += 1;
    if ((byte & 0x80) === 0) {
      return { value, next: cursor };
    }
    shift += 7;
  }
  return null;
}

/** The first length-delimited value of `field`, or null when absent or truncated. */
function readLengthDelimitedField(bytes: Uint8Array, field: number): Uint8Array | null {
  let cursor = 0;
  while (cursor < bytes.length) {
    const key = readVarint(bytes, cursor);
    if (!key) return null;
    cursor = key.next;
    const fieldNumber = Math.floor(key.value / 8);
    const wireType = key.value % 8;
    if (wireType === WIRE_VARINT) {
      const skipped = readVarint(bytes, cursor);
      if (!skipped) return null;
      cursor = skipped.next;
    } else if (wireType === WIRE_FIXED64) {
      cursor += 8;
    } else if (wireType === WIRE_FIXED32) {
      cursor += 4;
    } else if (wireType === WIRE_LENGTH_DELIMITED) {
      const length = readVarint(bytes, cursor);
      if (!length) return null;
      const start = length.next;
      const end = start + length.value;
      if (fieldNumber === field) {
        // A truncated prefix still carries the kind; read what is there.
        return bytes.subarray(start, Math.min(end, bytes.length));
      }
      cursor = end;
    } else {
      return null;
    }
  }
  return null;
}

function decodeBase64Prefix(signature: string): Uint8Array | null {
  const prefix = signature.slice(0, SIGNATURE_PREFIX_CHARS - (SIGNATURE_PREFIX_CHARS % 4));
  try {
    return new Uint8Array(Buffer.from(prefix, "base64"));
  } catch {
    return null;
  }
}

export function isClaudeNarrationSignature(signature: unknown): boolean {
  if (typeof signature !== "string" || signature.length === 0) {
    return false;
  }
  const bytes = decodeBase64Prefix(signature);
  if (!bytes) return false;
  const envelope = readLengthDelimitedField(bytes, ENVELOPE_FIELD);
  if (!envelope) return false;
  const header = readLengthDelimitedField(envelope, HEADER_FIELD);
  if (!header) return false;
  const kind = readLengthDelimitedField(header, KIND_FIELD);
  if (!kind) return false;
  return Buffer.from(kind).toString("utf8") === NARRATION_KIND;
}

/** A complete thinking block (it carries its signature) that is the person-facing narration. */
export function isClaudeNarrationThinkingBlock(block: {
  type?: unknown;
  signature?: unknown;
}): boolean {
  return block.type === "thinking" && isClaudeNarrationSignature(block.signature);
}
