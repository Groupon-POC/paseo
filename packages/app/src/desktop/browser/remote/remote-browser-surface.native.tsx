// Added for Groupon Desk (fork of Paseo, Apache-2.0): a phone's surface of a daemon-hosted browser tab: the latest picture, a tap as a click, a pan as a scroll.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  PanResponder,
  PixelRatio,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type PanResponderGestureState,
} from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useStableEvent } from "@/hooks/use-stable-event";
import { inlineUnistylesStyle } from "@/styles/unistyles-inline-style";
import {
  letterboxRect,
  mouseInputEvent,
  viewerSizeInput,
  wheelInputEvent,
  type DrawnFrameRect,
  type ViewerSize,
} from "./remote-browser-input";
import { startBrowserStream, type RemoteBrowserFrame } from "./stream";
import {
  VIEWER_JPEG_QUALITY,
  VIEWER_SIZE_DEBOUNCE_MS,
  type RemoteBrowserSurfaceProps,
} from "./surface-contract";

interface DrawnPicture {
  uri: string;
  device: { width: number; height: number };
}

const TAP_SLOP = 8;
const NO_KEYS = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };

function pictureUri(frame: RemoteBrowserFrame): string {
  const type = frame.header.format === "png" ? "image/png" : "image/jpeg";
  return `data:${type};base64,${Buffer.from(frame.bytes).toString("base64")}`;
}

export function RemoteBrowserSurface({
  client,
  browserId,
  isActive,
  onStatus,
  onFocusPane,
  testID,
}: RemoteBrowserSurfaceProps) {
  const [viewer, setViewer] = useState<ViewerSize | null>(null);
  const [picture, setPicture] = useState<DrawnPicture | null>(null);
  const streamingRef = useRef(false);
  const rectRef = useRef<DrawnFrameRect | null>(null);
  const panStartRef = useRef<{ x: number; y: number } | null>(null);
  const panLastRef = useRef<{ x: number; y: number } | null>(null);
  const reportStatus = useStableEvent(onStatus);
  const focusPane = useStableEvent(() => onFocusPane?.());
  const send = useStableEvent(
    (event: Parameters<NonNullable<typeof client>["sendBrowserInput"]>[1]) => {
      if (!client || !streamingRef.current) return;
      client.sendBrowserInput(browserId, event);
    },
  );
  const draw = useStableEvent((frame: RemoteBrowserFrame) => {
    setPicture({
      uri: pictureUri(frame),
      device: { width: frame.header.deviceWidth, height: frame.header.deviceHeight },
    });
  });

  const rect = useMemo(
    () => (viewer && picture ? letterboxRect({ viewer, device: picture.device }) : null),
    [picture, viewer],
  );
  rectRef.current = rect;
  const source = useMemo(() => (picture ? { uri: picture.uri } : null), [picture]);

  useEffect(() => {
    if (!viewer) return;
    const timer = setTimeout(() => {
      const size = viewerSizeInput({ ...viewer, devicePixelRatio: PixelRatio.get() });
      if (size) send(size);
    }, VIEWER_SIZE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [send, viewer]);

  const hasViewer = viewer !== null;
  const viewerRef = useRef(viewer);
  viewerRef.current = viewer;
  useEffect(() => {
    const size = viewerRef.current;
    if (!client || !isActive || !hasViewer || !size) return;
    reportStatus({ kind: "connecting" });
    const stream = startBrowserStream({
      client,
      browserId,
      viewer: {
        width: Math.max(1, Math.round(size.width)),
        height: Math.max(1, Math.round(size.height)),
        deviceScaleFactor: PixelRatio.get(),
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

  const handleLayout = useStableEvent((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    setViewer((current) =>
      current && current.width === width && current.height === height ? current : { width, height },
    );
  });

  const tap = useStableEvent((point: { x: number; y: number }) => {
    const drawn = rectRef.current;
    if (!drawn) return;
    const base = { ...NO_KEYS, ...point, button: 0, detail: 1 };
    const move = mouseInputEvent({ ...base, action: "move", buttons: 0 }, drawn);
    const down = mouseInputEvent({ ...base, action: "down", buttons: 1 }, drawn);
    const up = mouseInputEvent({ ...base, action: "up", buttons: 0 }, drawn);
    if (move) send(move);
    if (down) send(down);
    if (up) send(up);
  });

  const scroll = useStableEvent(
    (point: { x: number; y: number }, delta: { x: number; y: number }) => {
      const drawn = rectRef.current;
      if (!drawn) return;
      const wheel = wheelInputEvent(
        { ...NO_KEYS, ...point, deltaX: -delta.x, deltaY: -delta.y },
        drawn,
      );
      if (wheel) send(wheel);
    },
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event: GestureResponderEvent) => {
          const point = { x: event.nativeEvent.locationX, y: event.nativeEvent.locationY };
          panStartRef.current = point;
          panLastRef.current = point;
          focusPane();
        },
        onPanResponderMove: (event: GestureResponderEvent, gesture: PanResponderGestureState) => {
          const start = panStartRef.current;
          const last = panLastRef.current;
          if (!start || !last) return;
          const point = { x: start.x + gesture.dx, y: start.y + gesture.dy };
          if (Math.abs(gesture.dx) < TAP_SLOP && Math.abs(gesture.dy) < TAP_SLOP) return;
          scroll(point, { x: point.x - last.x, y: point.y - last.y });
          panLastRef.current = point;
        },
        onPanResponderRelease: (
          _event: GestureResponderEvent,
          gesture: PanResponderGestureState,
        ) => {
          const start = panStartRef.current;
          panStartRef.current = null;
          panLastRef.current = null;
          if (!start) return;
          if (Math.abs(gesture.dx) < TAP_SLOP && Math.abs(gesture.dy) < TAP_SLOP) tap(start);
        },
        onPanResponderTerminate: () => {
          panStartRef.current = null;
          panLastRef.current = null;
        },
      }),
    [focusPane, scroll, tap],
  );

  return (
    <View
      style={styles.surface}
      onLayout={handleLayout}
      testID={testID}
      {...panResponder.panHandlers}
    >
      {source && rect ? (
        <Image
          accessibilityIgnoresInvertColors
          source={source}
          resizeMode="stretch"
          style={[
            styles.picture,
            inlineUnistylesStyle({
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
            }),
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  surface: {
    flex: 1,
    minHeight: 0,
    overflow: "hidden",
    backgroundColor: theme.colors.surface1,
  },
  picture: {
    position: "absolute",
  },
}));
