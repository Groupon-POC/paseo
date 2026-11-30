// Added for Groupon Desk (fork of Paseo, Apache-2.0): a viewer's input events and the engine's keyboard events, turned into Chrome DevTools Protocol Input commands for the daemon's own browser.
import type { BrowserInputEvent, BrowserInputModifier } from "@getpaseo/protocol/messages";
import type { IsolatedKeyboardInputEvent } from "./automation/trusted-input.js";

export interface CdpInputCommand {
  method: "Input.dispatchMouseEvent" | "Input.dispatchKeyEvent" | "Input.insertText";
  params: Record<string, unknown>;
}

interface KeyDescriptor {
  key: string;
  shiftKey?: string;
  code: string;
  vk: number;
  text?: string;
  keypad?: boolean;
  location?: number;
}

const MODIFIER_MASKS: Record<BrowserInputModifier, number> = {
  Alt: 1,
  Control: 2,
  Meta: 4,
  Shift: 8,
};

const KEY_TABLE: readonly KeyDescriptor[] = [
  ...Array.from({ length: 26 }, (_, index): KeyDescriptor => {
    const upper = String.fromCharCode(65 + index);
    return { key: upper.toLowerCase(), shiftKey: upper, code: `Key${upper}`, vk: 65 + index };
  }),
  ...Array.from(
    { length: 10 },
    (_, digit): KeyDescriptor => ({
      key: String(digit),
      shiftKey: ")!@#$%^&*("[digit],
      code: `Digit${digit}`,
      vk: 48 + digit,
    }),
  ),
  ...Array.from(
    { length: 10 },
    (_, digit): KeyDescriptor => ({
      key: String(digit),
      code: `Numpad${digit}`,
      vk: 96 + digit,
      keypad: true,
      location: 3,
    }),
  ),
  { key: "*", code: "NumpadMultiply", vk: 106, keypad: true, location: 3 },
  { key: "+", code: "NumpadAdd", vk: 107, keypad: true, location: 3 },
  { key: "-", code: "NumpadSubtract", vk: 109, keypad: true, location: 3 },
  { key: ".", code: "NumpadDecimal", vk: 110, keypad: true, location: 3 },
  { key: "/", code: "NumpadDivide", vk: 111, keypad: true, location: 3 },
  { key: "Enter", code: "NumpadEnter", vk: 13, text: "\r", keypad: true, location: 3 },
  { key: "Enter", code: "Enter", vk: 13, text: "\r" },
  { key: "Backspace", code: "Backspace", vk: 8 },
  { key: "Tab", code: "Tab", vk: 9 },
  { key: "Escape", code: "Escape", vk: 27 },
  { key: " ", code: "Space", vk: 32, text: " " },
  { key: "Delete", code: "Delete", vk: 46 },
  { key: "Insert", code: "Insert", vk: 45 },
  { key: "Home", code: "Home", vk: 36 },
  { key: "End", code: "End", vk: 35 },
  { key: "PageUp", code: "PageUp", vk: 33 },
  { key: "PageDown", code: "PageDown", vk: 34 },
  { key: "ArrowLeft", code: "ArrowLeft", vk: 37 },
  { key: "ArrowUp", code: "ArrowUp", vk: 38 },
  { key: "ArrowRight", code: "ArrowRight", vk: 39 },
  { key: "ArrowDown", code: "ArrowDown", vk: 40 },
  { key: "Shift", code: "ShiftLeft", vk: 16, location: 1 },
  { key: "Shift", code: "ShiftRight", vk: 16, location: 2 },
  { key: "Control", code: "ControlLeft", vk: 17, location: 1 },
  { key: "Control", code: "ControlRight", vk: 17, location: 2 },
  { key: "Alt", code: "AltLeft", vk: 18, location: 1 },
  { key: "Alt", code: "AltRight", vk: 18, location: 2 },
  { key: "Meta", code: "MetaLeft", vk: 91, location: 1 },
  { key: "Meta", code: "MetaRight", vk: 92, location: 2 },
  { key: "CapsLock", code: "CapsLock", vk: 20 },
  ...Array.from(
    { length: 12 },
    (_, index): KeyDescriptor => ({
      key: `F${index + 1}`,
      code: `F${index + 1}`,
      vk: 112 + index,
    }),
  ),
  { key: ";", shiftKey: ":", code: "Semicolon", vk: 186 },
  { key: "=", shiftKey: "+", code: "Equal", vk: 187 },
  { key: ",", shiftKey: "<", code: "Comma", vk: 188 },
  { key: "-", shiftKey: "_", code: "Minus", vk: 189 },
  { key: ".", shiftKey: ">", code: "Period", vk: 190 },
  { key: "/", shiftKey: "?", code: "Slash", vk: 191 },
  { key: "`", shiftKey: "~", code: "Backquote", vk: 192 },
  { key: "[", shiftKey: "{", code: "BracketLeft", vk: 219 },
  { key: "\\", shiftKey: "|", code: "Backslash", vk: 220 },
  { key: "]", shiftKey: "}", code: "BracketRight", vk: 221 },
  { key: "'", shiftKey: '"', code: "Quote", vk: 222 },
];

const DESCRIPTORS_BY_CODE = new Map(KEY_TABLE.map((entry) => [entry.code, entry]));

/** The engine names arrows the Electron way (Down, Left...); the table knows the DOM names. */
const ELECTRON_KEY_NAMES: Record<string, string> = {
  Down: "ArrowDown",
  Left: "ArrowLeft",
  Right: "ArrowRight",
  Up: "ArrowUp",
  Esc: "Escape",
  Space: " ",
  Return: "Enter",
};

interface ResolvedKey {
  key: string;
  code: string;
  vk: number;
  text: string | null;
  keypad: boolean;
  location: number;
}

/**
 * What Chrome needs to know about a key: its DOM key, its physical code, Windows virtual key
 * code and the text it produces, from the key and code a viewer reports.
 */
export function resolveKey(input: { key: string; code?: string }): ResolvedKey {
  const byCode = input.code ? DESCRIPTORS_BY_CODE.get(input.code) : undefined;
  const descriptor = byCode ?? findDescriptorByKey(input.key);
  if (descriptor) {
    const printable = input.key.length === 1 ? input.key : null;
    return {
      key: input.key,
      code: descriptor.code,
      vk: descriptor.vk,
      text: descriptor.text ?? printable,
      keypad: descriptor.keypad === true,
      location: descriptor.location ?? 0,
    };
  }
  return {
    key: input.key,
    code: input.code ?? "",
    vk: 0,
    text: input.key.length === 1 ? input.key : null,
    keypad: false,
    location: 0,
  };
}

function findDescriptorByKey(key: string): KeyDescriptor | undefined {
  const named = key === "Spacebar" ? " " : key;
  return (
    KEY_TABLE.find((entry) => entry.key === named && !entry.keypad) ??
    KEY_TABLE.find((entry) => entry.shiftKey === named) ??
    KEY_TABLE.find((entry) => entry.key.toLowerCase() === named.toLowerCase() && !entry.keypad)
  );
}

export function modifierMask(modifiers: readonly BrowserInputModifier[] | undefined): number {
  return (modifiers ?? []).reduce((mask, modifier) => mask | MODIFIER_MASKS[modifier], 0);
}

function mouseButtonMask(button: string | undefined): number {
  switch (button) {
    case "left":
      return 1;
    case "right":
      return 2;
    case "middle":
      return 4;
    default:
      return 0;
  }
}

const MOUSE_EVENT_TYPES = {
  move: "mouseMoved",
  down: "mousePressed",
  up: "mouseReleased",
} as const;

type ViewerMouseEvent = Extract<BrowserInputEvent, { type: "mouse" }>;
type ViewerKeyEvent = Extract<BrowserInputEvent, { type: "key" }>;

function mouseEventToCdp(event: ViewerMouseEvent): CdpInputCommand {
  const button = event.button ?? (event.action === "move" ? "none" : "left");
  const defaultButtons = event.action === "down" ? mouseButtonMask(button) : 0;
  return {
    method: "Input.dispatchMouseEvent",
    params: {
      type: MOUSE_EVENT_TYPES[event.action],
      x: event.x,
      y: event.y,
      button,
      buttons: event.buttons ?? defaultButtons,
      clickCount: event.clickCount ?? (event.action === "move" ? 0 : 1),
      modifiers: modifierMask(event.modifiers),
    },
  };
}

function keyEventText(event: ViewerKeyEvent, resolved: ResolvedKey, modifiers: number): string {
  if (event.action === "up") return "";
  if (event.text !== undefined) return event.text;
  const shortcut = (modifiers & (MODIFIER_MASKS.Control | MODIFIER_MASKS.Meta)) !== 0;
  if (shortcut && resolved.key !== "Enter") return "";
  return resolved.text ?? "";
}

function keyEventType(action: "down" | "up", text: string): "keyDown" | "keyUp" | "rawKeyDown" {
  if (action === "up") return "keyUp";
  return text ? "keyDown" : "rawKeyDown";
}

function keyEventToCdp(event: ViewerKeyEvent): CdpInputCommand {
  const resolved = resolveKey({ key: event.key, code: event.code });
  const modifiers = modifierMask(event.modifiers);
  const text = keyEventText(event, resolved, modifiers);
  return {
    method: "Input.dispatchKeyEvent",
    params: {
      type: keyEventType(event.action, text),
      key: resolved.key,
      code: resolved.code,
      windowsVirtualKeyCode: resolved.vk,
      nativeVirtualKeyCode: resolved.vk,
      modifiers,
      ...(text ? { text, unmodifiedText: text } : {}),
      autoRepeat: event.repeat === true,
      isKeypad: resolved.keypad,
      location: resolved.location,
    },
  };
}

/** A viewer's event as the one CDP command it becomes; `viewer_size` is not input and yields null. */
export function viewerInputToCdp(event: BrowserInputEvent): CdpInputCommand | null {
  switch (event.type) {
    case "mouse":
      return mouseEventToCdp(event);
    case "wheel":
      return {
        method: "Input.dispatchMouseEvent",
        params: {
          type: "mouseWheel",
          x: event.x,
          y: event.y,
          deltaX: event.deltaX,
          deltaY: event.deltaY,
          modifiers: modifierMask(event.modifiers),
        },
      };
    case "key":
      return keyEventToCdp(event);
    case "insert_text":
      return { method: "Input.insertText", params: { text: event.text } };
    case "viewer_size":
      return null;
  }
}

/**
 * The engine's Electron-shaped keyboard events (keyDown, char, keyUp per trusted-input.ts) as CDP
 * key events: a keyDown is a rawKeyDown (Enter carries its "\r"), a char inserts only printable
 * text, a keyUp is a keyUp.
 */
export function engineKeyEventToCdp(event: IsolatedKeyboardInputEvent): CdpInputCommand | null {
  if (event.type === "char") {
    if (event.keyCode.length !== 1) return null;
    return {
      method: "Input.dispatchKeyEvent",
      params: {
        type: "char",
        key: event.keyCode,
        text: event.keyCode,
        unmodifiedText: event.keyCode,
        modifiers: 0,
      },
    };
  }
  const key = ELECTRON_KEY_NAMES[event.keyCode] ?? event.keyCode;
  const resolved = resolveKey({ key });
  const text = event.type === "keyDown" && resolved.key === "Enter" ? "\r" : "";
  return {
    method: "Input.dispatchKeyEvent",
    params: {
      type: keyEventType(event.type === "keyUp" ? "up" : "down", text),
      key: resolved.key,
      code: resolved.code,
      windowsVirtualKeyCode: resolved.vk,
      nativeVirtualKeyCode: resolved.vk,
      modifiers: 0,
      ...(text ? { text, unmodifiedText: text } : {}),
      autoRepeat: false,
      isKeypad: resolved.keypad,
      location: resolved.location,
    },
  };
}
