// Added for Groupon Desk (fork of Paseo, Apache-2.0): the engine's tests, copied from packages/desktop/src/features/browser-automation at commit a3cffc63d so the daemon's copy stays proven; the events carry no skipIfUnhandled.
import { describe, expect, test } from "vitest";
import type { IsolatedKeyboardInputEvent } from "./trusted-input.js";
import { dispatchTrustedKey } from "./trusted-input.js";

describe("trusted browser input", () => {
  test.each([
    ["a", "a", ["keyDown", "char", "keyUp"]],
    ["Z", "Z", ["keyDown", "char", "keyUp"]],
    ["ArrowDown", "Down", ["keyDown", "keyUp"]],
  ])("sends %s as key code %s", (key, keyCode, types) => {
    const events: IsolatedKeyboardInputEvent[] = [];

    dispatchTrustedKey((event) => {
      events.push(event);
    }, key);

    expect(events).toEqual(
      types.map((type) => ({
        type,
        keyCode,
      })),
    );
  });

  test("inserts a named Space keypress", () => {
    const events: IsolatedKeyboardInputEvent[] = [];

    dispatchTrustedKey((event) => {
      events.push(event);
    }, "Space");

    expect(events).toEqual([
      { type: "keyDown", keyCode: "Space" },
      { type: "char", keyCode: " " },
      { type: "keyUp", keyCode: "Space" },
    ]);
  });
});
