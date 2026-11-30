// Added for Groupon Desk (fork of Paseo, Apache-2.0): the web (and Electron) surface of a daemon-hosted browser tab: the daemon's pictures on an image, the mouse, wheel, keyboard and paste back to the page.
import { createElement, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useStableEvent } from "@/hooks/use-stable-event";
import {
  isUrlFieldShortcut,
  keyInputEvent,
  letterboxRect,
  mouseInputEvent,
  shouldPreventDefaultForKey,
  viewerSizeInput,
  wheelInputEvent,
  type DrawnFrameRect,
  type ViewerSize,
} from "./remote-browser-input";
import { createFrameUrlKeeper } from "./frame-url";
import { startBrowserStream, type RemoteBrowserFrame } from "./stream";
import {
  VIEWER_JPEG_QUALITY,
  VIEWER_SIZE_DEBOUNCE_MS,
  type RemoteBrowserSurfaceProps,
} from "./surface-contract";

const HOST_STYLE: CSSProperties = {
  position: "absolute",
  inset: 0,
  overflow: "hidden",
  outline: "none",
  cursor: "default",
  userSelect: "none",
  WebkitUserSelect: "none",
  touchAction: "none",
};

const IMAGE_STYLE: CSSProperties = {
  position: "absolute",
  left: 0,
  top: 0,
  width: 0,
  height: 0,
  pointerEvents: "none",
  display: "none",
};

function devicePixelRatio(): number {
  return typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
}

export function RemoteBrowserSurface({
  client,
  browserId,
  isActive,
  onStatus,
  onFocusPane,
  onUrlFieldShortcut,
  testID,
}: RemoteBrowserSurfaceProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const viewerRef = useRef<ViewerSize | null>(null);
  const deviceRef = useRef<{ width: number; height: number } | null>(null);
  const rectRef = useRef<DrawnFrameRect | null>(null);
  const streamingRef = useRef(false);
  const frameUrlsRef = useRef(
    createFrameUrlKeeper({
      create: (blob) => URL.createObjectURL(blob),
      revoke: (url) => URL.revokeObjectURL(url),
    }),
  );
  const pendingMoveRef = useRef<MouseEvent | null>(null);
  const pendingWheelRef = useRef<Parameters<typeof wheelInputEvent>[0] | null>(null);
  const [hasViewer, setHasViewer] = useState(false);
  const [focused, setFocused] = useState(false);
  const reportStatus = useStableEvent(onStatus);
  const focusPane = useStableEvent(() => onFocusPane?.());
  const openUrlField = useStableEvent(onUrlFieldShortcut);
  const send = useStableEvent(
    (event: Parameters<NonNullable<typeof client>["sendBrowserInput"]>[1]) => {
      if (!client || !streamingRef.current) return;
      client.sendBrowserInput(browserId, event);
    },
  );

  const relayout = useCallback(() => {
    const image = imageRef.current;
    const viewer = viewerRef.current;
    const device = deviceRef.current;
    if (!image || !viewer || !device) return;
    const rect = letterboxRect({ viewer, device });
    rectRef.current = rect;
    image.style.display = rect.width > 0 ? "block" : "none";
    image.style.left = `${rect.left}px`;
    image.style.top = `${rect.top}px`;
    image.style.width = `${rect.width}px`;
    image.style.height = `${rect.height}px`;
  }, []);

  const draw = useStableEvent(async (frame: RemoteBrowserFrame) => {
    const image = imageRef.current;
    if (!image) return;
    const type = frame.header.format === "png" ? "image/png" : "image/jpeg";
    image.src = frameUrlsRef.current.show(new Blob([frame.bytes], { type }));
    try {
      await image.decode();
    } catch {
      // A picture the browser could not decode stays off screen; the next frame replaces it.
    }
    deviceRef.current = { width: frame.header.deviceWidth, height: frame.header.deviceHeight };
    relayout();
    frameUrlsRef.current.shown();
  });

  useEffect(() => {
    const frameUrls = frameUrlsRef.current;
    return () => frameUrls.dispose();
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof ResizeObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      // A hidden retained pane measures zero; keep the last real size until it is back.
      if (width <= 0 || height <= 0) return;
      viewerRef.current = { width, height };
      setHasViewer(true);
      relayout();
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        const size = viewerSizeInput({ width, height, devicePixelRatio: devicePixelRatio() });
        if (size) send(size);
      }, VIEWER_SIZE_DEBOUNCE_MS);
    });
    observer.observe(host);
    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [relayout, send]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!client || !isActive || !hasViewer || !viewer) return;
    reportStatus({ kind: "connecting" });
    const stream = startBrowserStream({
      client,
      browserId,
      viewer: {
        width: Math.max(1, Math.round(viewer.width)),
        height: Math.max(1, Math.round(viewer.height)),
        deviceScaleFactor: devicePixelRatio(),
        quality: VIEWER_JPEG_QUALITY,
      },
      draw,
      onStatus: reportStatus,
    });
    streamingRef.current = true;
    return () => {
      streamingRef.current = false;
      stream.dispose();
    };
  }, [browserId, client, draw, hasViewer, isActive, reportStatus]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const viewerPoint = (event: MouseEvent) => {
      const bounds = host.getBoundingClientRect();
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    };
    const sendMouse = (event: MouseEvent, action: "move" | "down" | "up") => {
      const rect = rectRef.current;
      if (!rect) return;
      const input = mouseInputEvent(
        {
          action,
          ...viewerPoint(event),
          button: event.button,
          buttons: event.buttons,
          detail: event.detail,
          altKey: event.altKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          shiftKey: event.shiftKey,
        },
        rect,
      );
      if (input) send(input);
    };
    const flushMove = () => {
      const event = pendingMoveRef.current;
      pendingMoveRef.current = null;
      if (event) sendMouse(event, "move");
    };
    const onMouseMove = (event: MouseEvent) => {
      if (!pendingMoveRef.current) requestAnimationFrame(flushMove);
      pendingMoveRef.current = event;
    };
    const onMouseDown = (event: MouseEvent) => {
      event.preventDefault();
      host.focus();
      focusPane();
      flushMove();
      sendMouse(event, "down");
    };
    const onMouseUp = (event: MouseEvent) => {
      flushMove();
      sendMouse(event, "up");
    };
    // The wheel scrolls the page the moment the pointer is over it, focused or not, as a
    // webview would; a trackpad fires many events per second, so they merge into one input
    // per animation frame with the deltas summed and the newest point and modifiers.
    const flushWheel = () => {
      const pending = pendingWheelRef.current;
      pendingWheelRef.current = null;
      const rect = rectRef.current;
      if (!pending || !rect) return;
      const input = wheelInputEvent(pending, rect);
      if (input) send(input);
    };
    const onWheel = (event: WheelEvent) => {
      if (!rectRef.current) return;
      event.preventDefault();
      const point = viewerPoint(event);
      const pending = pendingWheelRef.current;
      pendingWheelRef.current = {
        ...point,
        deltaX: (pending?.deltaX ?? 0) + event.deltaX,
        deltaY: (pending?.deltaY ?? 0) + event.deltaY,
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
      };
      if (!pending) requestAnimationFrame(flushWheel);
    };
    const onKey = (event: KeyboardEvent, action: "down" | "up") => {
      const key = {
        action,
        key: event.key,
        code: event.code,
        repeat: event.repeat,
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
      };
      if (action === "down" && isUrlFieldShortcut(key)) {
        event.preventDefault();
        openUrlField();
        return;
      }
      if (action === "down" && event.key === "Escape") {
        host.blur();
        return;
      }
      if (shouldPreventDefaultForKey(key)) event.preventDefault();
      event.stopPropagation();
      send(keyInputEvent(key));
    };
    const onKeyDown = (event: KeyboardEvent) => onKey(event, "down");
    const onKeyUp = (event: KeyboardEvent) => onKey(event, "up");
    const onPaste = (event: ClipboardEvent) => {
      if (document.activeElement !== host) return;
      const text = event.clipboardData?.getData("text") ?? "";
      if (!text) return;
      event.preventDefault();
      send({ type: "insert_text", text });
    };
    const onContextMenu = (event: MouseEvent) => event.preventDefault();
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    host.addEventListener("mousemove", onMouseMove);
    host.addEventListener("mousedown", onMouseDown);
    host.addEventListener("mouseup", onMouseUp);
    host.addEventListener("wheel", onWheel, { passive: false });
    host.addEventListener("keydown", onKeyDown);
    host.addEventListener("keyup", onKeyUp);
    host.addEventListener("contextmenu", onContextMenu);
    host.addEventListener("focus", onFocus);
    host.addEventListener("blur", onBlur);
    document.addEventListener("paste", onPaste);
    return () => {
      host.removeEventListener("mousemove", onMouseMove);
      host.removeEventListener("mousedown", onMouseDown);
      host.removeEventListener("mouseup", onMouseUp);
      host.removeEventListener("wheel", onWheel);
      host.removeEventListener("keydown", onKeyDown);
      host.removeEventListener("keyup", onKeyUp);
      host.removeEventListener("contextmenu", onContextMenu);
      host.removeEventListener("focus", onFocus);
      host.removeEventListener("blur", onBlur);
      document.removeEventListener("paste", onPaste);
    };
  }, [focusPane, openUrlField, send]);

  const setHostNode = useCallback((node: HTMLDivElement | null) => {
    hostRef.current = node;
  }, []);
  const setImageNode = useCallback((node: HTMLImageElement | null) => {
    imageRef.current = node;
    if (node) node.draggable = false;
  }, []);

  return (
    <View style={styles.surface} testID={testID}>
      {createElement(
        "div",
        { ref: setHostNode, tabIndex: 0, role: "application", style: HOST_STYLE },
        createElement("img", { ref: setImageNode, alt: "", style: IMAGE_STYLE }),
      )}
      {focused ? <View pointerEvents="none" style={styles.focusRing} /> : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  surface: {
    flex: 1,
    minHeight: 0,
    backgroundColor: theme.colors.surface1,
  },
  focusRing: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 2,
    borderColor: theme.colors.borderAccent,
  },
}));
