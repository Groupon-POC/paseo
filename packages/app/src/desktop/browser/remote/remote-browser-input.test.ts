// Added for Groupon Desk (fork of Paseo, Apache-2.0): the viewer's geometry and events map to the page's CSS pixels and the protocol's input events.
import { describe, expect, it } from "vitest";
import {
  isUrlFieldShortcut,
  keyInputEvent,
  letterboxRect,
  mapViewerPointToPage,
  mouseInputEvent,
  printableText,
  shouldPreventDefaultForKey,
  viewerSizeInput,
  wheelInputEvent,
} from "./remote-browser-input";

const noKeys = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };

describe("letterboxRect", () => {
  it("fits a wide page into a narrow viewer, keeping the aspect and centring vertically", () => {
    expect(
      letterboxRect({ viewer: { width: 500, height: 800 }, device: { width: 1000, height: 400 } }),
    ).toEqual({ left: 0, top: 300, width: 500, height: 200, scale: 0.5 });
  });

  it("never scales a page above one viewer pixel per CSS pixel", () => {
    expect(
      letterboxRect({ viewer: { width: 1000, height: 1000 }, device: { width: 400, height: 300 } }),
    ).toEqual({ left: 300, top: 350, width: 400, height: 300, scale: 1 });
  });

  it("is empty for a hidden viewer", () => {
    expect(
      letterboxRect({ viewer: { width: 0, height: 0 }, device: { width: 400, height: 300 } }),
    ).toEqual({ left: 0, top: 0, width: 0, height: 0, scale: 1 });
  });
});

describe("mapViewerPointToPage", () => {
  const rect = { left: 100, top: 50, width: 400, height: 300, scale: 0.5 };

  it("maps a viewer point through the picture's offset and scale", () => {
    expect(mapViewerPointToPage({ x: 300, y: 200 }, rect)).toEqual({ x: 400, y: 300 });
  });

  it("drops a point outside the picture unless asked to clamp it to the edge", () => {
    expect(mapViewerPointToPage({ x: 10, y: 10 }, rect)).toBeNull();
    expect(mapViewerPointToPage({ x: 10, y: 10 }, rect, { clamp: true })).toEqual({ x: 0, y: 0 });
    expect(mapViewerPointToPage({ x: 900, y: 900 }, rect, { clamp: true })).toEqual({
      x: 800,
      y: 600,
    });
  });
});

describe("mouse and wheel events", () => {
  const rect = { left: 0, top: 0, width: 800, height: 600, scale: 1 };

  it("sends a left double click with its modifiers at the page point", () => {
    expect(
      mouseInputEvent(
        {
          ...noKeys,
          shiftKey: true,
          action: "down",
          x: 10,
          y: 20,
          button: 0,
          buttons: 1,
          detail: 2,
        },
        rect,
      ),
    ).toEqual({
      type: "mouse",
      action: "down",
      x: 10,
      y: 20,
      button: "left",
      buttons: 1,
      clickCount: 2,
      modifiers: ["Shift"],
    });
  });

  it("names the right button and sends a move with no button", () => {
    expect(
      mouseInputEvent(
        { ...noKeys, action: "up", x: 1, y: 1, button: 2, buttons: 0, detail: 1 },
        rect,
      ),
    ).toMatchObject({ button: "right", clickCount: 1 });
    expect(
      mouseInputEvent(
        { ...noKeys, action: "move", x: 1, y: 1, button: 0, buttons: 0, detail: 0 },
        rect,
      ),
    ).toMatchObject({ button: "none", clickCount: 0, modifiers: [] });
  });

  it("drops a move outside the picture but clamps a release to its edge", () => {
    expect(
      mouseInputEvent(
        { ...noKeys, action: "move", x: -5, y: 1, button: 0, buttons: 0, detail: 0 },
        rect,
      ),
    ).toBeNull();
    expect(
      mouseInputEvent(
        { ...noKeys, action: "up", x: -5, y: 1, button: 0, buttons: 0, detail: 1 },
        rect,
      ),
    ).toMatchObject({ x: 0, y: 1 });
  });

  it("scales wheel deltas back to CSS pixels", () => {
    const half = { left: 0, top: 0, width: 400, height: 300, scale: 0.5 };
    expect(wheelInputEvent({ ...noKeys, x: 200, y: 150, deltaX: 0, deltaY: 60 }, half)).toEqual({
      type: "wheel",
      x: 400,
      y: 300,
      deltaX: 0,
      deltaY: 120,
      modifiers: [],
    });
  });
});

describe("key events", () => {
  it("carries the typed character on a key down, and none on a key up or a shortcut", () => {
    expect(
      keyInputEvent({ ...noKeys, action: "down", key: "a", code: "KeyA", repeat: false }),
    ).toEqual({
      type: "key",
      action: "down",
      key: "a",
      code: "KeyA",
      text: "a",
      modifiers: [],
      repeat: false,
    });
    expect(
      keyInputEvent({ ...noKeys, action: "up", key: "a", code: "KeyA", repeat: false }),
    ).not.toHaveProperty("text");
    expect(
      keyInputEvent({
        ...noKeys,
        metaKey: true,
        action: "down",
        key: "a",
        code: "KeyA",
        repeat: false,
      }),
    ).toMatchObject({ modifiers: ["Meta"] });
    expect(
      keyInputEvent({
        ...noKeys,
        metaKey: true,
        action: "down",
        key: "a",
        code: "KeyA",
        repeat: false,
      }),
    ).not.toHaveProperty("text");
  });

  it("treats Enter as a carriage return and a named key as no text", () => {
    expect(printableText({ key: "Enter", ctrlKey: false, metaKey: false })).toBe("\r");
    expect(printableText({ key: "ArrowDown", ctrlKey: false, metaKey: false })).toBeNull();
    expect(printableText({ key: "é", ctrlKey: false, metaKey: false })).toBe("é");
  });

  it("keeps page keys and shortcuts from the viewer's own browser, except Escape and the URL shortcut", () => {
    const key = (overrides: Partial<Parameters<typeof shouldPreventDefaultForKey>[0]>) => ({
      ...noKeys,
      action: "down" as const,
      key: "a",
      code: "KeyA",
      repeat: false,
      ...overrides,
    });
    expect(shouldPreventDefaultForKey(key({ key: "Tab", code: "Tab" }))).toBe(true);
    expect(shouldPreventDefaultForKey(key({ key: " ", code: "Space" }))).toBe(true);
    expect(shouldPreventDefaultForKey(key({ key: "ArrowLeft", code: "ArrowLeft" }))).toBe(true);
    expect(shouldPreventDefaultForKey(key({ key: "Backspace", code: "Backspace" }))).toBe(true);
    expect(shouldPreventDefaultForKey(key({ metaKey: true, key: "r", code: "KeyR" }))).toBe(true);
    expect(shouldPreventDefaultForKey(key({ ctrlKey: true, key: "f", code: "KeyF" }))).toBe(true);
    expect(shouldPreventDefaultForKey(key({ metaKey: true, key: "l", code: "KeyL" }))).toBe(false);
    expect(shouldPreventDefaultForKey(key({ key: "Escape", code: "Escape" }))).toBe(false);
    expect(shouldPreventDefaultForKey(key({}))).toBe(false);
  });

  it("recognises Control or Meta with L as the URL field shortcut", () => {
    expect(isUrlFieldShortcut({ ...noKeys, metaKey: true, key: "l", code: "KeyL" })).toBe(true);
    expect(isUrlFieldShortcut({ ...noKeys, ctrlKey: true, key: "L", code: "KeyL" })).toBe(true);
    expect(
      isUrlFieldShortcut({ ...noKeys, metaKey: true, shiftKey: true, key: "l", code: "KeyL" }),
    ).toBe(false);
    expect(isUrlFieldShortcut({ ...noKeys, key: "l", code: "KeyL" })).toBe(false);
  });
});

describe("viewerSizeInput", () => {
  it("rounds the size and carries the device scale, and is nothing for a hidden viewer", () => {
    expect(viewerSizeInput({ width: 799.6, height: 600.2, devicePixelRatio: 2 })).toEqual({
      type: "viewer_size",
      width: 800,
      height: 600,
      deviceScaleFactor: 2,
    });
    expect(
      viewerSizeInput({ width: 800, height: 600, devicePixelRatio: Number.NaN }),
    ).toMatchObject({
      deviceScaleFactor: 1,
    });
    expect(viewerSizeInput({ width: 0, height: 600, devicePixelRatio: 2 })).toBeNull();
  });
});
