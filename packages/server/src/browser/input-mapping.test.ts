// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests of the input mapping onto Chrome DevTools Protocol commands.
import { describe, expect, test } from "vitest";
import {
  engineKeyEventToCdp,
  modifierMask,
  resolveKey,
  viewerInputToCdp,
} from "./input-mapping.js";

describe("resolveKey", () => {
  test.each([
    [
      { key: "a", code: "KeyA" },
      { code: "KeyA", vk: 65, text: "a" },
    ],
    [
      { key: "A", code: "KeyA" },
      { code: "KeyA", vk: 65, text: "A" },
    ],
    [
      { key: "7", code: "Digit7" },
      { code: "Digit7", vk: 55, text: "7" },
    ],
    [
      { key: "&", code: "Digit7" },
      { code: "Digit7", vk: 55, text: "&" },
    ],
    [{ key: "Enter" }, { code: "Enter", vk: 13, text: "\r" }],
    [{ key: "Backspace" }, { code: "Backspace", vk: 8, text: null }],
    [{ key: "Tab" }, { code: "Tab", vk: 9, text: null }],
    [{ key: "Escape" }, { code: "Escape", vk: 27, text: null }],
    [{ key: "ArrowLeft" }, { code: "ArrowLeft", vk: 37, text: null }],
    [{ key: "PageDown" }, { code: "PageDown", vk: 34, text: null }],
    [{ key: "Delete" }, { code: "Delete", vk: 46, text: null }],
    [{ key: " " }, { code: "Space", vk: 32, text: " " }],
    [
      { key: "Shift", code: "ShiftRight" },
      { code: "ShiftRight", vk: 16, text: null },
    ],
    [{ key: "Meta" }, { code: "MetaLeft", vk: 91, text: null }],
    [{ key: "F5" }, { code: "F5", vk: 116, text: null }],
    [{ key: "?" }, { code: "Slash", vk: 191, text: "?" }],
    [
      { key: "[", code: "BracketLeft" },
      { code: "BracketLeft", vk: 219, text: "[" },
    ],
    [{ key: "z" }, { code: "KeyZ", vk: 90, text: "z" }],
  ])("resolves %j", (input, expected) => {
    expect(resolveKey(input)).toMatchObject(expected);
  });

  test("a key the table does not know keeps its name with no virtual key code", () => {
    expect(resolveKey({ key: "MediaPlayPause" })).toEqual({
      key: "MediaPlayPause",
      code: "",
      vk: 0,
      text: null,
      keypad: false,
      location: 0,
    });
  });

  test("the numeric keypad is marked as such", () => {
    expect(resolveKey({ key: "5", code: "Numpad5" })).toMatchObject({ vk: 101, keypad: true });
  });
});

describe("modifierMask", () => {
  test("adds Alt 1, Control 2, Meta 4, Shift 8", () => {
    expect(modifierMask(["Alt", "Control", "Meta", "Shift"])).toBe(15);
    expect(modifierMask(["Shift"])).toBe(8);
    expect(modifierMask(undefined)).toBe(0);
  });
});

describe("viewerInputToCdp", () => {
  test("a mouse press carries its button mask and click count", () => {
    expect(
      viewerInputToCdp({
        type: "mouse",
        action: "down",
        x: 10,
        y: 20,
        button: "left",
        clickCount: 2,
      }),
    ).toEqual({
      method: "Input.dispatchMouseEvent",
      params: {
        type: "mousePressed",
        x: 10,
        y: 20,
        button: "left",
        buttons: 1,
        clickCount: 2,
        modifiers: 0,
      },
    });
  });

  test("a mouse move without a button is a hover", () => {
    expect(viewerInputToCdp({ type: "mouse", action: "move", x: 1.5, y: 2.5 })).toEqual({
      method: "Input.dispatchMouseEvent",
      params: {
        type: "mouseMoved",
        x: 1.5,
        y: 2.5,
        button: "none",
        buttons: 0,
        clickCount: 0,
        modifiers: 0,
      },
    });
  });

  test("a release keeps the viewer's buttons state when given", () => {
    expect(
      viewerInputToCdp({
        type: "mouse",
        action: "up",
        x: 1,
        y: 2,
        button: "right",
        buttons: 0,
        modifiers: ["Shift"],
      }),
    ).toEqual({
      method: "Input.dispatchMouseEvent",
      params: {
        type: "mouseReleased",
        x: 1,
        y: 2,
        button: "right",
        buttons: 0,
        clickCount: 1,
        modifiers: 8,
      },
    });
  });

  test("a wheel event scrolls", () => {
    expect(viewerInputToCdp({ type: "wheel", x: 5, y: 6, deltaX: 0, deltaY: 120 })).toEqual({
      method: "Input.dispatchMouseEvent",
      params: { type: "mouseWheel", x: 5, y: 6, deltaX: 0, deltaY: 120, modifiers: 0 },
    });
  });

  test("a printable key down carries its text as keyDown", () => {
    expect(viewerInputToCdp({ type: "key", action: "down", key: "a", code: "KeyA" })).toEqual({
      method: "Input.dispatchKeyEvent",
      params: {
        type: "keyDown",
        key: "a",
        code: "KeyA",
        windowsVirtualKeyCode: 65,
        nativeVirtualKeyCode: 65,
        modifiers: 0,
        text: "a",
        unmodifiedText: "a",
        autoRepeat: false,
        isKeypad: false,
        location: 0,
      },
    });
  });

  test("a shortcut key down carries no text so the page sees the shortcut, not a letter", () => {
    expect(
      viewerInputToCdp({
        type: "key",
        action: "down",
        key: "c",
        code: "KeyC",
        modifiers: ["Meta"],
      }),
    ).toEqual({
      method: "Input.dispatchKeyEvent",
      params: {
        type: "rawKeyDown",
        key: "c",
        code: "KeyC",
        windowsVirtualKeyCode: 67,
        nativeVirtualKeyCode: 67,
        modifiers: 4,
        autoRepeat: false,
        isKeypad: false,
        location: 0,
      },
    });
  });

  test("Enter carries a carriage return, a key up carries nothing", () => {
    expect(viewerInputToCdp({ type: "key", action: "down", key: "Enter", repeat: true })).toEqual({
      method: "Input.dispatchKeyEvent",
      params: expect.objectContaining({
        type: "keyDown",
        text: "\r",
        autoRepeat: true,
        windowsVirtualKeyCode: 13,
      }),
    });
    expect(viewerInputToCdp({ type: "key", action: "up", key: "Enter" })).toEqual({
      method: "Input.dispatchKeyEvent",
      params: expect.objectContaining({ type: "keyUp", windowsVirtualKeyCode: 13 }),
    });
    expect(
      viewerInputToCdp({ type: "key", action: "up", key: "Enter" })?.params,
    ).not.toHaveProperty("text");
  });

  test("a viewer's own text wins over the table", () => {
    expect(
      viewerInputToCdp({ type: "key", action: "down", key: "Dead", code: "Quote", text: "é" })
        ?.params,
    ).toMatchObject({ type: "keyDown", text: "é", code: "Quote" });
  });

  test("insert_text inserts, viewer_size is not input", () => {
    expect(viewerInputToCdp({ type: "insert_text", text: "hello" })).toEqual({
      method: "Input.insertText",
      params: { text: "hello" },
    });
    expect(viewerInputToCdp({ type: "viewer_size", width: 800, height: 600 })).toBeNull();
  });
});

describe("engineKeyEventToCdp", () => {
  test("keyDown, char, keyUp of a letter", () => {
    expect(engineKeyEventToCdp({ type: "keyDown", keyCode: "a" })?.params).toMatchObject({
      type: "rawKeyDown",
      key: "a",
      code: "KeyA",
      windowsVirtualKeyCode: 65,
    });
    expect(engineKeyEventToCdp({ type: "char", keyCode: "a" })).toEqual({
      method: "Input.dispatchKeyEvent",
      params: { type: "char", key: "a", text: "a", unmodifiedText: "a", modifiers: 0 },
    });
    expect(engineKeyEventToCdp({ type: "keyUp", keyCode: "a" })?.params).toMatchObject({
      type: "keyUp",
      windowsVirtualKeyCode: 65,
    });
  });

  test("Enter's keyDown carries the carriage return and no char follows", () => {
    expect(engineKeyEventToCdp({ type: "keyDown", keyCode: "Enter" })?.params).toMatchObject({
      type: "keyDown",
      key: "Enter",
      text: "\r",
      windowsVirtualKeyCode: 13,
    });
    expect(engineKeyEventToCdp({ type: "char", keyCode: "Enter" })).toBeNull();
  });

  test("Electron's arrow names map to the DOM keys", () => {
    expect(engineKeyEventToCdp({ type: "keyDown", keyCode: "Down" })?.params).toMatchObject({
      type: "rawKeyDown",
      key: "ArrowDown",
      code: "ArrowDown",
      windowsVirtualKeyCode: 40,
    });
  });

  test("Space is the space character", () => {
    expect(engineKeyEventToCdp({ type: "keyDown", keyCode: "Space" })?.params).toMatchObject({
      key: " ",
      code: "Space",
      windowsVirtualKeyCode: 32,
    });
    expect(engineKeyEventToCdp({ type: "char", keyCode: " " })?.params).toMatchObject({
      text: " ",
    });
  });
});
