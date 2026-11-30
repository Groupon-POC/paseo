// Added for Groupon Desk (fork of Paseo, Apache-2.0): pure mapping from a viewer's DOM-like events and geometry to the protocol's browser input events (CSS pixels of the page the daemon renders).
import type { BrowserInputEvent, BrowserInputModifier } from "@getpaseo/protocol/messages";

export interface ViewerSize {
  width: number;
  height: number;
}

/** Where the page's picture sits inside the viewer, in viewer pixels, and its scale to CSS pixels. */
export interface DrawnFrameRect {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Viewer pixels per CSS pixel of the page: at most 1, the picture is never blown up. */
  scale: number;
}

export interface ModifierKeys {
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

export interface ViewerMouseEvent extends ModifierKeys {
  action: "move" | "down" | "up";
  /** Relative to the viewer's top left corner, in viewer pixels. */
  x: number;
  y: number;
  button: number;
  buttons: number;
  /** `MouseEvent.detail`: the click count of a down or up. */
  detail: number;
}

export interface ViewerWheelEvent extends ModifierKeys {
  x: number;
  y: number;
  deltaX: number;
  deltaY: number;
}

export interface ViewerKeyEvent extends ModifierKeys {
  action: "down" | "up";
  key: string;
  code: string;
  repeat: boolean;
}

/**
 * The picture keeps the page's aspect, centred, at most one viewer pixel per CSS pixel: a small
 * pane sees the whole page smaller, a large pane sees it at its true size with room around it.
 */
export function letterboxRect(input: {
  viewer: ViewerSize;
  device: { width: number; height: number };
}): DrawnFrameRect {
  const { viewer, device } = input;
  if (viewer.width <= 0 || viewer.height <= 0 || device.width <= 0 || device.height <= 0) {
    return { left: 0, top: 0, width: 0, height: 0, scale: 1 };
  }
  const scale = Math.min(viewer.width / device.width, viewer.height / device.height, 1);
  const width = device.width * scale;
  const height = device.height * scale;
  return {
    left: (viewer.width - width) / 2,
    top: (viewer.height - height) / 2,
    width,
    height,
    scale,
  };
}

/** A viewer point in CSS pixels of the page; null when it falls outside the picture. */
export function mapViewerPointToPage(
  point: { x: number; y: number },
  rect: DrawnFrameRect,
  options: { clamp?: boolean } = {},
): { x: number; y: number } | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const inside =
    point.x >= rect.left &&
    point.x <= rect.left + rect.width &&
    point.y >= rect.top &&
    point.y <= rect.top + rect.height;
  if (!inside && !options.clamp) return null;
  const x = Math.min(Math.max(point.x, rect.left), rect.left + rect.width);
  const y = Math.min(Math.max(point.y, rect.top), rect.top + rect.height);
  return { x: (x - rect.left) / rect.scale, y: (y - rect.top) / rect.scale };
}

export function modifiersOf(keys: ModifierKeys): BrowserInputModifier[] {
  const modifiers: BrowserInputModifier[] = [];
  if (keys.altKey) modifiers.push("Alt");
  if (keys.ctrlKey) modifiers.push("Control");
  if (keys.metaKey) modifiers.push("Meta");
  if (keys.shiftKey) modifiers.push("Shift");
  return modifiers;
}

export function mouseButtonName(button: number): "left" | "middle" | "right" | "none" {
  if (button === 0) return "left";
  if (button === 1) return "middle";
  if (button === 2) return "right";
  return "none";
}

/** A move outside the picture is dropped; a press or release is clamped to its edge. */
export function mouseInputEvent(
  event: ViewerMouseEvent,
  rect: DrawnFrameRect,
): BrowserInputEvent | null {
  const point = mapViewerPointToPage(event, rect, { clamp: event.action !== "move" });
  if (!point) return null;
  return {
    type: "mouse",
    action: event.action,
    x: point.x,
    y: point.y,
    button: event.action === "move" ? "none" : mouseButtonName(event.button),
    buttons: event.buttons,
    clickCount: event.action === "move" ? 0 : Math.max(event.detail, 1),
    modifiers: modifiersOf(event),
  };
}

export function wheelInputEvent(
  event: ViewerWheelEvent,
  rect: DrawnFrameRect,
): BrowserInputEvent | null {
  const point = mapViewerPointToPage(event, rect, { clamp: true });
  if (!point) return null;
  return {
    type: "wheel",
    x: point.x,
    y: point.y,
    deltaX: event.deltaX / rect.scale,
    deltaY: event.deltaY / rect.scale,
    modifiers: modifiersOf(event),
  };
}

/** One character the key produces on its own; a shortcut (Control or Meta held) types nothing. */
export function printableText(
  event: Pick<ViewerKeyEvent, "key" | "ctrlKey" | "metaKey">,
): string | null {
  if (event.ctrlKey || event.metaKey) return null;
  if (event.key === "Enter") return "\r";
  if ([...event.key].length !== 1) return null;
  return event.key;
}

export function keyInputEvent(event: ViewerKeyEvent): BrowserInputEvent {
  const text = event.action === "down" ? printableText(event) : null;
  return {
    type: "key",
    action: event.action,
    key: event.key,
    code: event.code,
    ...(text === null ? {} : { text }),
    modifiers: modifiersOf(event),
    repeat: event.repeat,
  };
}

export function isUrlFieldShortcut(
  event: Pick<ViewerKeyEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">,
): boolean {
  if (event.altKey || event.shiftKey || (!event.metaKey && !event.ctrlKey)) return false;
  return event.key.toLowerCase() === "l" || event.code === "KeyL";
}

const PAGE_KEYS = new Set([
  "Tab",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Backspace",
  "Delete",
  "Home",
  "End",
  "PageUp",
  "PageDown",
  " ",
  "Enter",
]);

/**
 * What the viewer's own browser must not act on, because the page on the daemon gets it: keys
 * that scroll, move focus or edit, and shortcuts with Control or Meta. Two keys stay the
 * viewer's: Control/Meta+L opens the URL field and Escape leaves the page.
 */
export function shouldPreventDefaultForKey(event: ViewerKeyEvent): boolean {
  if (event.key === "Escape") return false;
  if (isUrlFieldShortcut(event)) return false;
  if (event.metaKey || event.ctrlKey) return true;
  return PAGE_KEYS.has(event.key);
}

export function viewerSizeInput(input: {
  width: number;
  height: number;
  devicePixelRatio: number;
}): Extract<BrowserInputEvent, { type: "viewer_size" }> | null {
  const width = Math.round(input.width);
  const height = Math.round(input.height);
  if (width <= 0 || height <= 0) return null;
  const ratio =
    Number.isFinite(input.devicePixelRatio) && input.devicePixelRatio > 0
      ? input.devicePixelRatio
      : 1;
  return { type: "viewer_size", width, height, deviceScaleFactor: ratio };
}
