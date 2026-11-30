// Changed for Groupon Desk (fork of Paseo, Apache-2.0): the tab's label, favicon and loading state come from the daemon's tab list when the daemon hosts browser tabs.
import { useMemo } from "react";
import { Image } from "react-native";
import { Globe } from "lucide-react-native";
import invariant from "tiny-invariant";
import { BrowserPane } from "@/desktop/browser/pane";
import { useDaemonBrowserAvailable } from "@/desktop/browser/availability";
import { usePaneContext, usePaneFocus } from "@/panels/pane-context";
import { definePanel, type PanelDescriptor, type PanelIconProps } from "@/panels/panel-registry";
import { useBrowserStore } from "@/desktop/browser/store";
import { useFetchQuery } from "@/data/query";
import { queryClient } from "@/data/query-client";
import { browserTabLabel, buildBrowsersQueryKey } from "@/screens/workspace/browsers/state";
import { useSessionStore } from "@/stores/session-store";
import { useWorkspaceDirectory } from "@/stores/session-store-hooks";

const getBrowserLabel = browserTabLabel;

interface BrowserTabFacts {
  url: string;
  title: string;
  faviconUrl: string | null;
  isLoading: boolean;
}

/** The tab as the daemon lists it, read from the workspace's browsers cache. */
function useDaemonBrowserTabFacts(
  browserId: string,
  context: { serverId: string; workspaceId: string },
  enabled: boolean,
): BrowserTabFacts | null {
  const client = useSessionStore((state) => state.sessions[context.serverId]?.client ?? null);
  const tabsQuery = useFetchQuery(
    {
      queryKey: buildBrowsersQueryKey(context.serverId, context.workspaceId || null),
      enabled: enabled && Boolean(client && context.workspaceId),
      dataShape: "value",
      queryFn: async () => {
        if (!client) {
          throw new Error("Workspace is not connected");
        }
        return client.listBrowserTabs(context.workspaceId);
      },
      staleTimeMs: 5_000,
    },
    queryClient,
  );
  return tabsQuery.data?.tabs.find((tab) => tab.id === browserId) ?? null;
}

function createBrowserTabIcon(faviconUrl: string | null) {
  return function BrowserTabIcon({ size, color }: PanelIconProps) {
    const source = useMemo(() => (faviconUrl ? { uri: faviconUrl } : undefined), []);
    const imageStyle = useMemo(() => ({ width: size, height: size, borderRadius: 3 }), [size]);

    if (faviconUrl) {
      return <Image accessibilityIgnoresInvertColors source={source} style={imageStyle} />;
    }

    return <Globe size={size} color={color} />;
  };
}

function useBrowserPanelDescriptor(
  target: {
    kind: "browser";
    browserId: string;
  },
  context: { serverId: string; workspaceId: string },
): PanelDescriptor {
  const daemonBrowserAvailable = useDaemonBrowserAvailable(context.serverId);
  const daemonTab = useDaemonBrowserTabFacts(target.browserId, context, daemonBrowserAvailable);
  // COMPAT(daemonBrowser): remove the Electron webview path after 2027-06-01 once every hand hosts browser tabs.
  const localBrowser = useBrowserStore((state) => state.browsersById[target.browserId] ?? null);
  const browser: BrowserTabFacts | null = daemonBrowserAvailable ? daemonTab : localBrowser;
  const url = browser?.url ?? "https://example.com";
  const icon = createBrowserTabIcon(browser?.faviconUrl ?? null);
  const label = getBrowserLabel({ title: browser?.title ?? "", url });

  return {
    label,
    subtitle: url,
    tooltip: url || label,
    titleState: "ready",
    icon,
    statusBucket: browser?.isLoading ? "running" : null,
  };
}

function BrowserPanel() {
  const { serverId, workspaceId, target } = usePaneContext();
  const { focusPane, isInteractive } = usePaneFocus();
  const cwd = useWorkspaceDirectory(serverId, workspaceId);
  invariant(target.kind === "browser", "BrowserPanel requires browser target");
  return (
    <BrowserPane
      browserId={target.browserId}
      serverId={serverId}
      workspaceId={workspaceId}
      cwd={cwd}
      isInteractive={isInteractive}
      onFocusPane={focusPane}
    />
  );
}

export const browserPanelRegistration = definePanel("browser", {
  component: BrowserPanel,
  useDescriptor: useBrowserPanelDescriptor,
});
