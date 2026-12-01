// Added for Groupon Desk (fork of Paseo, Apache-2.0): the Browser tab of a daemon-hosted page, one pane for the web, Electron and a phone: the toolbar drives the tab through the daemon; the surface is the page itself when this window hosts it, else its pictures with input sent back.
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Text, View } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, ExternalLink, RotateCw, Square } from "lucide-react-native";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import type {
  BrowserNavigateAction,
  BrowserTabInfo,
  BrowserTabViewport,
} from "@getpaseo/protocol/messages";
import { Alert } from "@/components/ui/alert";
import {
  mutedIconColorMapping,
  useIconButtonChromeStyle,
} from "@/components/ui/icon-button-chrome";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import {
  PaneContentToolbar,
  paneContentToolbarIconSize,
  ToolbarButton,
  ToolbarControls,
} from "@/components/ui/pane-content-toolbar";
import { useRetainedPanelActive } from "@/components/retained-panel";
import { EditingTextInput, type EditingTextInputHandle } from "@/components/ui/text-input";
import { useIsCompactFormFactor } from "@/constants/layout";
import { useFetchQuery } from "@/data/query";
import { queryClient } from "@/data/query-client";
import {
  DEVICE_SIZE_PRESETS,
  DeviceSizeMenu,
  deviceSizeIdForViewport,
  type DeviceSizeId,
} from "@/desktop/browser/toolbar";
import { useHubMachinesStore } from "@/groupon/hub-sync";
import { computerNameOf } from "@/groupon/your-macs-model";
import { useHostRuntimeClient, useHostRuntimeIsConnected, useHosts } from "@/runtime/host-runtime";
import { buildBrowsersQueryKey } from "@/screens/workspace/browsers/state";
import { useSessionStore } from "@/stores/session-store";
import type { Theme } from "@/styles/theme";
import { openExternalUrl } from "@/utils/open-external-url";
import { HostedBrowserSurface, useThisWindowHostsPage } from "./hosted-browser-surface";
import { isUrlFieldShortcut } from "./remote-browser-input";
import { RemoteBrowserSurface } from "./remote-browser-surface";
import type { RemoteBrowserSurfaceStatus } from "./surface-contract";

interface RemoteBrowserPaneProps {
  browserId: string;
  serverId: string;
  workspaceId: string;
  isInteractive?: boolean;
  onFocusPane?: () => void;
}

const BackIcon = withUnistyles(ArrowLeft, mutedIconColorMapping);
const ForwardIcon = withUnistyles(ArrowRight, mutedIconColorMapping);
const ReloadIcon = withUnistyles(RotateCw, mutedIconColorMapping);
const StopIcon = withUnistyles(Square, mutedIconColorMapping);
const OpenExternalIcon = withUnistyles(ExternalLink, mutedIconColorMapping);
const Spinner = withUnistyles(LoadingSpinner, (theme: Theme) => ({
  color: theme.colors.foregroundMuted,
}));
const UrlInput = withUnistyles(EditingTextInput, (theme: Theme) => ({
  placeholderTextColor: theme.colors.foregroundMuted,
}));

/** The Mac the tab runs on, named as Your Macs names it, else as the host registry does. */
function useComputerName(serverId: string): string {
  const hubViews = useHubMachinesStore((state) => state.machines);
  const hosts = useHosts();
  const hostname = useSessionStore(
    (state) => state.sessions[serverId]?.serverInfo?.hostname ?? null,
  );
  const host = hosts.find((entry) => entry.serverId === serverId);
  return computerNameOf(hubViews, serverId) ?? host?.label ?? hostname ?? serverId;
}

function viewportForDeviceSize(deviceSizeId: DeviceSizeId): BrowserTabViewport {
  const preset =
    DEVICE_SIZE_PRESETS.find((candidate) => candidate.id === deviceSizeId) ??
    DEVICE_SIZE_PRESETS[0];
  if (preset.width === null || preset.height === null) return { mode: "responsive" };
  return { mode: "fixed", width: preset.width, height: preset.height };
}

/** The tab as the daemon lists it; null until listed, and once it is gone. */
function useDaemonBrowserTab(input: {
  client: DaemonClient | null;
  isConnected: boolean;
  serverId: string;
  workspaceId: string;
  browserId: string;
}): { tab: BrowserTabInfo | null; listed: boolean } {
  const { client, isConnected, serverId, workspaceId, browserId } = input;
  const { t } = useTranslation();
  const tabsQuery = useFetchQuery(
    {
      queryKey: buildBrowsersQueryKey(serverId, workspaceId || null),
      enabled: Boolean(client && isConnected && workspaceId),
      dataShape: "value",
      queryFn: async () => {
        if (!client) throw new Error(t("workspace.browser.remote.disconnected"));
        return client.listBrowserTabs(workspaceId);
      },
      staleTimeMs: 5_000,
    },
    queryClient,
  );
  const tab = tabsQuery.data?.tabs.find((entry) => entry.id === browserId) ?? null;
  return { tab, listed: tabsQuery.isSuccess };
}

/** Drives the tab through the daemon; a refusal stays as the pane's error until dismissed. */
function useBrowserTabActions(input: {
  client: DaemonClient | null;
  browserId: string;
  isLoading: boolean;
  url: string | null;
}) {
  const { client, browserId, isLoading, url } = input;
  const { t } = useTranslation();
  const [actionError, setActionError] = useState<string | null>(null);
  const failed = useCallback(
    (payload: { success: boolean; error: string | null }) => {
      if (payload.success) return;
      setActionError(payload.error ?? t("workspace.browser.errors.failedToLoad"));
    },
    [t],
  );
  const navigate = useCallback(
    (action: BrowserNavigateAction, target?: string) => {
      if (!client) {
        setActionError(t("workspace.browser.remote.disconnected"));
        return;
      }
      setActionError(null);
      void client.navigateBrowserTab(browserId, action, target).then(failed);
    },
    [browserId, client, failed, t],
  );
  const back = useCallback(() => navigate("back"), [navigate]);
  const forward = useCallback(() => navigate("forward"), [navigate]);
  const reloadOrStop = useCallback(
    () => navigate(isLoading ? "stop" : "reload"),
    [isLoading, navigate],
  );
  const open = useCallback((target: string) => navigate("url", target), [navigate]);
  const openExternal = useCallback(() => {
    if (url) void openExternalUrl(url);
  }, [url]);
  const selectDeviceSize = useCallback(
    (deviceSizeId: DeviceSizeId) => {
      if (!client) return;
      setActionError(null);
      void client
        .setBrowserTabViewport(browserId, viewportForDeviceSize(deviceSizeId))
        .then(failed);
    },
    [browserId, client, failed],
  );
  const clearError = useCallback(() => setActionError(null), []);
  return {
    actionError,
    back,
    forward,
    reloadOrStop,
    open,
    openExternal,
    selectDeviceSize,
    clearError,
  };
}

function RemoteBrowserToolbar({
  tab,
  computerName,
  urlInputRef,
  onSubmitUrl,
  actions,
}: {
  tab: BrowserTabInfo | null;
  computerName: string;
  urlInputRef: RefObject<EditingTextInputHandle | null>;
  onSubmitUrl: (value: string) => void;
  actions: ReturnType<typeof useBrowserTabActions>;
}) {
  const { t } = useTranslation();
  const isCompact = useIsCompactFormFactor();
  const glyphSize = paneContentToolbarIconSize(isCompact);
  const menuTriggerStyle = useIconButtonChromeStyle({ size: "small", compact: isCompact });
  const [draftUrl, setDraftUrl] = useState(tab?.url ?? "");
  const tabUrl = tab?.url ?? null;
  useEffect(() => {
    if (tabUrl === null || urlInputRef.current?.isFocused()) return;
    urlInputRef.current?.replaceText(tabUrl);
    setDraftUrl(tabUrl);
  }, [tabUrl, urlInputRef]);
  const submit = useCallback(() => {
    const value = draftUrl.trim();
    if (!value) return;
    onSubmitUrl(value);
    urlInputRef.current?.blur();
  }, [draftUrl, onSubmitUrl, urlInputRef]);
  const isLoading = tab?.isLoading === true;
  const selectedDeviceSizeId = useMemo(
    () => (tab ? deviceSizeIdForViewport(tab.viewport) : "responsive"),
    [tab],
  );
  const reloadLabel = isLoading
    ? t("workspace.browser.controls.stopLoading")
    : t("workspace.browser.controls.refresh");

  return (
    <PaneContentToolbar>
      <View style={styles.chromeRow}>
        <ToolbarControls>
          <ToolbarButton
            label={t("workspace.browser.controls.back")}
            compact={isCompact}
            disabled={!tab?.canGoBack}
            onPress={actions.back}
          >
            <BackIcon size={glyphSize} />
          </ToolbarButton>
          <ToolbarButton
            label={t("workspace.browser.controls.forward")}
            compact={isCompact}
            disabled={!tab?.canGoForward}
            onPress={actions.forward}
          >
            <ForwardIcon size={glyphSize} />
          </ToolbarButton>
          <ToolbarButton
            label={reloadLabel}
            compact={isCompact}
            disabled={!tab}
            onPress={actions.reloadOrStop}
          >
            {isLoading ? <StopIcon size={glyphSize} /> : <ReloadIcon size={glyphSize} />}
          </ToolbarButton>
        </ToolbarControls>
        <View style={styles.urlBarWrap}>
          <UrlInput
            accessibilityLabel={t("workspace.browser.controls.browserUrl")}
            autoCapitalize="none"
            autoCorrect={false}
            initialValue={draftUrl}
            onChangeText={setDraftUrl}
            onSubmitEditing={submit}
            placeholder={t("workspace.browser.controls.enterUrl")}
            ref={urlInputRef}
            style={styles.urlInput}
          />
        </View>
        <ToolbarControls>
          <DeviceSizeMenu
            selectedId={selectedDeviceSizeId}
            onSelect={actions.selectDeviceSize}
            triggerStyle={menuTriggerStyle}
          />
          <ToolbarButton
            label={t("workspace.browser.remote.openExternal")}
            compact={isCompact}
            disabled={!tabUrl}
            onPress={actions.openExternal}
          >
            <OpenExternalIcon size={glyphSize} />
          </ToolbarButton>
        </ToolbarControls>
        {isCompact ? null : (
          <Text numberOfLines={1} style={styles.runsOn}>
            {t("workspace.browser.remote.runsOn", { host: computerName })}
          </Text>
        )}
      </View>
    </PaneContentToolbar>
  );
}

function ConnectingState({ url, isConnected }: { url: string | null; isConnected: boolean }) {
  const { t } = useTranslation();
  const text = isConnected
    ? t("workspace.browser.remote.connecting")
    : t("workspace.browser.remote.disconnected");
  return (
    <View style={styles.stateOverlay} pointerEvents="none">
      <Spinner size="small" />
      <Text style={styles.stateTitle}>{text}</Text>
      {url ? (
        <Text numberOfLines={1} style={styles.stateSubtitle}>
          {url}
        </Text>
      ) : null}
    </View>
  );
}

function ClosedState({ computerName }: { computerName: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.state}>
      <Text style={styles.stateTitle}>
        {t("workspace.browser.remote.closed", { host: computerName })}
      </Text>
    </View>
  );
}

/** One error shows at a time, the action's first; dismissed, it stays away until a different one. */
function usePaneError(input: {
  actionError: string | null;
  clearActionError: () => void;
  streamError: string | null;
  tabError: string | null;
}) {
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const errorText = input.actionError ?? input.streamError ?? input.tabError;
  const visibleError = errorText !== dismissedError ? errorText : null;
  const { clearActionError } = input;
  const dismissError = useCallback(() => {
    setDismissedError(errorText);
    clearActionError();
  }, [clearActionError, errorText]);
  return { visibleError, dismissError };
}

/** The page itself when this window hosts it (`hostedViewport` set), else the daemon's stream of it. */
function BrowserTabSurface({
  browserId,
  client,
  hostedViewport,
  isConnected,
  isPresented,
  onFocusPane,
  onStatus,
  onUrlFieldShortcut,
}: {
  browserId: string;
  client: DaemonClient | null;
  hostedViewport: BrowserTabViewport | null;
  isConnected: boolean;
  isPresented: boolean;
  onFocusPane?: () => void;
  onStatus: (status: RemoteBrowserSurfaceStatus) => void;
  onUrlFieldShortcut: () => void;
}) {
  if (hostedViewport) {
    return (
      <HostedBrowserSurface
        browserId={browserId}
        viewport={hostedViewport}
        isActive={isPresented}
        onFocusPane={onFocusPane}
        testID={`hosted-browser-surface-${browserId}`}
      />
    );
  }
  return (
    <RemoteBrowserSurface
      client={client}
      browserId={browserId}
      isActive={isConnected && isPresented}
      onStatus={onStatus}
      onFocusPane={onFocusPane}
      onUrlFieldShortcut={onUrlFieldShortcut}
      testID={`remote-browser-surface-${browserId}`}
    />
  );
}

/** Puts the caret in the URL field with its text selected, as Meta or Control with L does. */
function focusUrlInput(input: EditingTextInputHandle | null): void {
  if (!input) return;
  input.focus();
  input.setSelection({ start: 0, end: input.getText().length });
}

export function RemoteBrowserPane({
  browserId,
  serverId,
  workspaceId,
  isInteractive,
  onFocusPane,
}: RemoteBrowserPaneProps) {
  const { t } = useTranslation();
  const client = useHostRuntimeClient(serverId);
  const isConnected = useHostRuntimeIsConnected(serverId);
  const isPresented = useRetainedPanelActive();
  const computerName = useComputerName(serverId);
  const { tab, listed } = useDaemonBrowserTab({
    client,
    isConnected,
    serverId,
    workspaceId,
    browserId,
  });
  const tabUrl = tab?.url ?? null;
  const actions = useBrowserTabActions({
    client,
    browserId,
    isLoading: tab?.isLoading === true,
    url: tabUrl,
  });
  const [surfaceStatus, setSurfaceStatus] = useState<RemoteBrowserSurfaceStatus>({
    kind: "connecting",
  });
  // The page's host is this window: the webview is the surface, nothing streams or connects.
  const hostedHere = useThisWindowHostsPage(tab?.pageHostClientId);
  const urlInputRef = useRef<EditingTextInputHandle | null>(null);
  const focusUrlField = useCallback(() => focusUrlInput(urlInputRef.current), []);

  useEffect(() => {
    if (!isInteractive || typeof window === "undefined") return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isUrlFieldShortcut(event)) return;
      event.preventDefault();
      event.stopPropagation();
      focusUrlField();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [focusUrlField, isInteractive]);

  const { visibleError, dismissError } = usePaneError({
    actionError: actions.actionError,
    clearActionError: actions.clearError,
    streamError: surfaceStatus.kind === "error" ? surfaceStatus.message : null,
    tabError: tab?.lastError ?? null,
  });

  const closed = (listed && tab === null) || surfaceStatus.kind === "ended";
  const showConnecting =
    !closed && !hostedHere && (surfaceStatus.kind === "connecting" || !isConnected);

  return (
    <View style={styles.container}>
      <RemoteBrowserToolbar
        tab={tab}
        computerName={computerName}
        urlInputRef={urlInputRef}
        onSubmitUrl={actions.open}
        actions={actions}
      />
      {visibleError ? (
        <View style={styles.errorRow}>
          <Alert
            size="sm"
            variant="error"
            description={visibleError}
            onDismiss={dismissError}
            dismissLabel={t("workspace.browser.remote.dismissError")}
          />
        </View>
      ) : null}
      <View style={styles.content}>
        {closed ? (
          <ClosedState computerName={computerName} />
        ) : (
          <BrowserTabSurface
            browserId={browserId}
            client={client}
            hostedViewport={hostedHere ? (tab?.viewport ?? null) : null}
            isConnected={isConnected}
            isPresented={isPresented}
            onFocusPane={onFocusPane}
            onStatus={setSurfaceStatus}
            onUrlFieldShortcut={focusUrlField}
          />
        )}
        {showConnecting ? <ConnectingState url={tabUrl} isConnected={isConnected} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    minHeight: 0,
    backgroundColor: theme.colors.surface0,
  },
  chromeRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[2],
  },
  urlBarWrap: {
    flex: 1,
    minWidth: 0,
    height: 28,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing[2],
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.colors.surface1,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  urlInput: {
    flex: 1,
    minWidth: 0,
    fontSize: theme.fontSize.base,
    color: theme.colors.foreground,
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  runsOn: {
    flexShrink: 1,
    maxWidth: 200,
    fontSize: theme.fontSize.sm,
    color: theme.colors.foregroundMuted,
  },
  errorRow: {
    paddingHorizontal: theme.spacing[2],
    paddingVertical: theme.spacing[1],
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  content: {
    flex: 1,
    minHeight: 0,
  },
  state: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing[2],
    padding: theme.spacing[4],
  },
  stateOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing[2],
    padding: theme.spacing[4],
    backgroundColor: theme.colors.surface1,
  },
  stateTitle: {
    fontSize: theme.fontSize.base,
    fontWeight: "500",
    color: theme.colors.foreground,
    textAlign: "center",
  },
  stateSubtitle: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.foregroundMuted,
    textAlign: "center",
  },
}));
