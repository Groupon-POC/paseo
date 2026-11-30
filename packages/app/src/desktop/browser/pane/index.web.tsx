// Changed for Groupon Desk (fork of Paseo, Apache-2.0): a daemon that hosts browser tabs shows them here as a remote view; without one, Paseo's unavailable state stays.
import { useMemo } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet, useUnistyles } from "react-native-unistyles";
import { useDaemonBrowserAvailable } from "@/desktop/browser/availability";
import { RemoteBrowserPane } from "@/desktop/browser/remote/remote-browser-pane";

interface BrowserPaneProps {
  browserId: string;
  serverId: string;
  workspaceId: string;
  cwd: string | null;
  isInteractive?: boolean;
  onFocusPane?: () => void;
}

export function BrowserPane(props: BrowserPaneProps) {
  const daemonBrowserAvailable = useDaemonBrowserAvailable(props.serverId);
  if (daemonBrowserAvailable) {
    return (
      <RemoteBrowserPane
        browserId={props.browserId}
        serverId={props.serverId}
        workspaceId={props.workspaceId}
        isInteractive={props.isInteractive}
        onFocusPane={props.onFocusPane}
      />
    );
  }
  return <UnavailableBrowserPane browserId={props.browserId} />;
}

function UnavailableBrowserPane({ browserId }: Pick<BrowserPaneProps, "browserId">) {
  const { t } = useTranslation();
  const { theme } = useUnistyles();
  const titleStyle = useMemo(
    () => [styles.title, { color: theme.colors.foreground }],
    [theme.colors.foreground],
  );
  const subtitleStyle = useMemo(
    () => [styles.subtitle, { color: theme.colors.foregroundMuted }],
    [theme.colors.foregroundMuted],
  );

  return (
    <View style={styles.container}>
      <Text style={titleStyle}>{t("workspace.browser.unavailable.title")}</Text>
      <Text style={subtitleStyle}>{t("workspace.browser.unavailable.subtitle")}</Text>
      <Text style={subtitleStyle}>{t("workspace.browser.session", { browserId })}</Text>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 16,
  },
  title: {
    fontSize: theme.fontSize.base,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: theme.fontSize.sm,
  },
}));
