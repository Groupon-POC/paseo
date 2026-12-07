import { describe, expect, test } from "vitest";

import { isClaudeNarrationSignature, isClaudeNarrationThinkingBlock } from "./narration.js";
import { signatureOfKind } from "../test-utils/claude-narration-signature.js";

// The first 24 bytes of a narration block's signature, as Claude Code journaled it on
// 2026-12-07 (the rest of a real signature is opaque and irrelevant to the kind).
const RECORDED_NARRATION_SIGNATURE_PREFIX = "CAQSvQYKEQgUGAI4AUIJbmFycmF0aW9u";

describe("isClaudeNarrationSignature", () => {
  test("recognises the recorded narration signature prefix", () => {
    expect(isClaudeNarrationSignature(`${RECORDED_NARRATION_SIGNATURE_PREFIX}EgwAAAAA`)).toBe(true);
  });

  test("reads the kind from a full-length signature", () => {
    expect(isClaudeNarrationSignature(signatureOfKind("narration"))).toBe(true);
  });

  test("an ordinary thinking signature is not narration", () => {
    expect(isClaudeNarrationSignature(signatureOfKind("thinking"))).toBe(false);
  });

  test.each([undefined, "", "not base64 at all!", "AAAA", 42])(
    "an unreadable signature (%s) is not narration",
    (signature) => {
      expect(isClaudeNarrationSignature(signature)).toBe(false);
    },
  );
});

describe("isClaudeNarrationThinkingBlock", () => {
  test("only a thinking block with a narration signature qualifies", () => {
    const signature = signatureOfKind("narration");
    expect(isClaudeNarrationThinkingBlock({ type: "thinking", signature })).toBe(true);
    expect(isClaudeNarrationThinkingBlock({ type: "thinking_delta", signature })).toBe(false);
    expect(isClaudeNarrationThinkingBlock({ type: "thinking", signature: "" })).toBe(false);
  });
});
