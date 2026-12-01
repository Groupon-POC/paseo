// Added for Groupon Desk (fork of Paseo, Apache-2.0): the surface of a browser tab whose page this very window hosts: the webview itself, presented into the pane, no stream and no relayed input.
import {
  createElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import type { BrowserTabViewport } from "@getpaseo/protocol/messages";
import { useStableEvent } from "@/hooks/use-stable-event";
import {
  getHostedBrowserPage,
  subscribeHostedBrowserPages,
} from "@/desktop/browser/host/page-host";
import {
  presentBrowserWebview,
  releaseResidentBrowserWebview,
} from "@/desktop/browser/resident-webviews";
import { getOrCreateClientId } from "@/utils/client-id";

/** Whether the tab's page host is this very window (its client id), once the id is known. */
export function useThisWindowHostsPage(pageHostClientId: string | null | undefined): boolean {
  const [ownClientId, setOwnClientId] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void getOrCreateClientId().then((clientId) => {
      if (!cancelled) setOwnClientId(clientId);
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    ownClientId !== null && typeof pageHostClientId === "string" && pageHostClientId === ownClientId
  );
}

const HOST_STYLE: CSSProperties = {
  position: "absolute",
  inset: 0,
  overflow: "hidden",
};

export interface HostedBrowserSurfaceProps {
  browserId: string;
  viewport: BrowserTabViewport;
  /** The page shows only while the pane is on screen; parked otherwise, still alive. */
  isActive: boolean;
  onFocusPane?: () => void;
  testID?: string;
}

export function useHostedBrowserPage(browserId: string) {
  return useSyncExternalStore(
    subscribeHostedBrowserPages,
    () => getHostedBrowserPage(browserId),
    () => getHostedBrowserPage(browserId),
  );
}

export function HostedBrowserSurface({
  browserId,
  viewport,
  isActive,
  onFocusPane,
  testID,
}: HostedBrowserSurfaceProps) {
  const { t } = useTranslation();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const page = useHostedBrowserPage(browserId);
  const webview = page?.webview ?? null;
  const focusPane = useStableEvent(() => onFocusPane?.());

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !webview || !isActive) return;
    const present = () => presentBrowserWebview(browserId, webview, host, host, viewport);
    present();
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => present());
    observer?.observe(host);
    const onFocus = () => focusPane();
    webview.addEventListener("focus", onFocus);
    webview.addEventListener("mousedown", onFocus);
    return () => {
      observer?.disconnect();
      webview.removeEventListener("focus", onFocus);
      webview.removeEventListener("mousedown", onFocus);
      releaseResidentBrowserWebview(browserId, webview);
    };
  }, [browserId, focusPane, isActive, viewport, webview]);

  const setHostNode = useCallback((node: HTMLDivElement | null) => {
    hostRef.current = node;
  }, []);

  return (
    <View style={styles.surface} testID={testID}>
      {createElement("div", { ref: setHostNode, style: HOST_STYLE })}
      {webview ? null : (
        <View style={styles.state} pointerEvents="none">
          <Text style={styles.stateTitle}>{t("workspace.browser.remote.opening")}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  surface: {
    flex: 1,
    minHeight: 0,
    backgroundColor: theme.colors.surface1,
  },
  state: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    padding: theme.spacing[4],
  },
  stateTitle: {
    fontSize: theme.fontSize.base,
    fontWeight: "500",
    color: theme.colors.foregroundMuted,
    textAlign: "center",
  },
}));
