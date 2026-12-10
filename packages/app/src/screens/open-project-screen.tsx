// Changed for Groupon Desk (fork of Paseo, Apache-2.0): the { G } mark; the History tile; the From GitHub tile; Your phone in place of Pair device; Your access wraps under the tiles rather than being cut; the Improve this repository tile. On a phone the home keeps only Add a project and From GitHub (owner, 2026-12-08). A Mac the window cannot reach is named in plain words, its transport error only on a wide window. The line waits until the Mac has been away for 15 s (`groupon/host-offline.ts`).
import { useHosts, useHostRuntimeLastError } from "@/runtime/host-runtime";
import { useCallback, useEffect, useState, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { View, Text, Pressable, ScrollView } from "react-native";
import { StyleSheet, useUnistyles } from "react-native-unistyles";
import { useRouter } from "expo-router";
import {
  BookOpen,
  FolderOpen,
  History,
  Inbox,
  Plug,
  Smartphone,
  WandSparkles,
} from "lucide-react-native";
import { ThemedGrouponMark } from "@/groupon/groupon-mark";
import { HUB_HISTORY_ROUTE } from "@/groupon/history-screen";
import { useHostOfflineNoticeDue } from "@/groupon/host-offline";
import {
  GROUPON_COMPUTER_NOTICE,
  GROUPON_GITHUB,
  GROUPON_HISTORY,
  GROUPON_IMPROVE,
  GROUPON_PHONE,
  GROUPON_STANDARDS,
} from "@/groupon/strings";
import { HomeAccess } from "@/groupon/home-access";
import { useOpenGithubProject } from "@/groupon/github-project-store";
import { useImproveRepositoryStore } from "@/groupon/improve-repository-store";
import { GitHubIcon } from "@/components/icons/github-icon";
import { CommunityLinks } from "@/components/community-links";
import { MenuHeader } from "@/components/headers/menu-header";
import { useOpenAddProject } from "@/hooks/use-open-add-project";
import { useImportSession } from "@/hooks/use-import-session";
import { useHostChooser } from "@/hosts/host-chooser";
import { usePanelStore } from "@/stores/panel-store";
import {
  useIsCompactFormFactor,
  HEADER_INNER_HEIGHT,
  HEADER_INNER_HEIGHT_MOBILE,
  HEADER_TOP_PADDING_MOBILE,
} from "@/constants/layout";
import { useLocalDaemonServerId } from "@/hooks/use-is-local-daemon";
import { buildSettingsHostSectionRoute, buildSettingsSectionRoute } from "@/utils/host-routes";

const WINDOW_CONTENT_DATASET = { "window-content": "" };

export function OpenProjectScreen() {
  const { t } = useTranslation();
  const hosts = useHosts();
  const router = useRouter();
  const openDesktopAgentList = usePanelStore((s) => s.openDesktopAgentList);
  const openProjectPicker = useOpenAddProject();
  const openGithubProject = useOpenGithubProject();
  const importSession = useImportSession();
  const chooseHost = useHostChooser();
  const localServerId = useLocalDaemonServerId();

  const isCompactLayout = useIsCompactFormFactor();

  useEffect(() => {
    if (!isCompactLayout) {
      openDesktopAgentList();
    }
  }, [isCompactLayout, openDesktopAgentList]);

  const handleOpenPicker = useCallback(() => {
    void openProjectPicker();
  }, [openProjectPicker]);

  const handleOpenGithub = useCallback(() => openGithubProject(), [openGithubProject]);
  const handleOpenHistory = useCallback(() => router.push(HUB_HISTORY_ROUTE), [router]);
  const handleOpenPhone = useCallback(
    () => router.push(buildSettingsSectionRoute("phone")),
    [router],
  );
  const handleOpenStandards = useCallback(
    () => router.push(buildSettingsSectionRoute("standards")),
    [router],
  );
  const openImprove = useImproveRepositoryStore((state) => state.open);
  const handleOpenImprove = useCallback(() => openImprove(), [openImprove]);

  const handleOpenProviders = useCallback(() => {
    chooseHost({
      title: "Choose host",
      onChooseHost: (serverId) => {
        router.push(buildSettingsHostSectionRoute(serverId, "providers"));
      },
    });
  }, [chooseHost, router]);

  return (
    <View style={styles.container}>
      <MenuHeader borderless />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        dataSet={WINDOW_CONTENT_DATASET}
      >
        <View style={styles.content}>
          <View style={styles.logo}>
            <ThemedGrouponMark size={96} />
          </View>
          {hosts.map((host) => (
            <HostError
              key={host.serverId}
              serverId={host.serverId}
              label={host.label}
              showReason={!isCompactLayout}
            />
          ))}
          <View style={styles.home}>
            <View style={styles.tiles}>
              <HomeTile
                icon={FolderOpen}
                title={t("openProject.tiles.addProject.title")}
                description={t("openProject.tiles.addProject.description")}
                onPress={handleOpenPicker}
                testID="open-project-submit"
                accent
              />
              <HomeTile
                icon={GitHubIcon}
                title={GROUPON_GITHUB.title}
                description={GROUPON_GITHUB.description}
                onPress={handleOpenGithub}
                testID="open-project-groupon-github"
                accent
              />
              {isCompactLayout ? null : (
                <>
                  <HomeTile
                    icon={History}
                    title={GROUPON_HISTORY.title}
                    description={GROUPON_HISTORY.openHint}
                    onPress={handleOpenHistory}
                    testID="open-project-hub-history"
                  />
                  <HomeTile
                    icon={Inbox}
                    title={t("openProject.tiles.importSession.title")}
                    description={t("openProject.tiles.importSession.description")}
                    onPress={importSession.open}
                    testID="open-project-import-session"
                  />
                  <HomeTile
                    icon={Plug}
                    title={t("openProject.tiles.setupProviders.title")}
                    description={t("openProject.tiles.setupProviders.description")}
                    onPress={handleOpenProviders}
                    testID="open-project-setup-providers"
                  />
                  {localServerId ? (
                    <HomeTile
                      icon={Smartphone}
                      title={GROUPON_PHONE.title}
                      description={GROUPON_PHONE.tileDescription}
                      onPress={handleOpenPhone}
                      testID="open-project-phone"
                    />
                  ) : null}
                  <HomeTile
                    icon={BookOpen}
                    title={GROUPON_STANDARDS.title}
                    description={GROUPON_STANDARDS.tileDescription}
                    onPress={handleOpenStandards}
                    testID="open-project-standards"
                  />
                  <HomeTile
                    icon={WandSparkles}
                    title={GROUPON_IMPROVE.title}
                    description={GROUPON_IMPROVE.tileDescription}
                    onPress={handleOpenImprove}
                    testID="open-project-improve-repository"
                  />
                </>
              )}
            </View>
            {isCompactLayout ? null : <HomeAccess />}
          </View>
        </View>
        <View style={styles.communityRow}>
          <CommunityLinks />
        </View>
      </ScrollView>
      {importSession.sheet}
    </View>
  );
}

/**
 * Groupon Desk: the transport's own error ("The operation couldn't be completed. Socket is not
 * connected") told a person nothing, in red, once per Mac on every network change of a phone. The
 * line says the Mac is not connected and that the window reconnects; a wide window keeps the reason
 * under it for whoever debugs.
 */
function HostError({
  serverId,
  label,
  showReason,
}: {
  serverId: string;
  label: string;
  showReason: boolean;
}) {
  const error = useHostRuntimeLastError(serverId);
  const offlineNoticeDue = useHostOfflineNoticeDue(serverId);
  if (!error || !offlineNoticeDue) return null;
  return (
    <View style={styles.hostError} accessibilityRole="alert">
      <Text style={styles.hostErrorLine}>{GROUPON_COMPUTER_NOTICE.homeLine(label)}</Text>
      {showReason ? <Text style={styles.hostErrorReason}>{error}</Text> : null}
    </View>
  );
}

interface HomeTileProps {
  icon: ComponentType<{ size: number; color: string }>;
  title: string;
  description: string;
  onPress: () => void;
  testID?: string;
  accent?: boolean;
}

function HomeTile({ icon: Icon, title, description, onPress, testID, accent }: HomeTileProps) {
  // useUnistyles is acceptable here: leaf component, off the hot path (home screen renders once).
  const { theme } = useUnistyles();
  const [hovered, setHovered] = useState(false);
  const handleHoverIn = useCallback(() => setHovered(true), []);
  const handleHoverOut = useCallback(() => setHovered(false), []);

  const iconColor = accent ? theme.colors.accent : theme.colors.foregroundMuted;

  const pressableStyle = useCallback(
    ({ pressed }: { pressed: boolean }) => [
      styles.tile,
      hovered && styles.tileHovered,
      pressed && styles.tilePressed,
    ],
    [hovered],
  );

  return (
    <Pressable
      onPress={onPress}
      onHoverIn={handleHoverIn}
      onHoverOut={handleHoverOut}
      testID={testID}
      style={pressableStyle}
    >
      <Icon size={20} color={iconColor} />
      <View style={styles.tileText}>
        <Text style={styles.tileTitle}>{title}</Text>
        <Text style={styles.tileDescription}>{description}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    flex: 1,
    backgroundColor: theme.colors.surface0,
    userSelect: "none",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  content: {
    position: "relative",
    flexGrow: 1,
    flexShrink: 0,
    justifyContent: { xs: "flex-start", md: "center" },
    alignItems: "center",
    gap: 0,
    padding: theme.spacing[6],
    paddingTop: { xs: theme.spacing[12], md: theme.spacing[6] },
  },
  logo: {
    marginBottom: theme.spacing[8],
  },
  hostError: {
    maxWidth: 452,
    alignItems: "center",
    gap: theme.spacing[1],
  },
  hostErrorLine: {
    color: theme.colors.statusWarning,
    fontSize: theme.fontSize.base,
    textAlign: "center",
  },
  hostErrorReason: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    textAlign: "center",
  },
  home: {
    marginTop: { xs: theme.spacing[6], md: theme.spacing[12] },
    width: "100%",
    maxWidth: { xs: 452, lg: 452 + 400 + 24 },
    // Your access beside the tiles on a wide window, above them on a narrow one; a wide window
    // too narrow for both (the sidebar open at 1200 by 800) wraps it under the tiles, never cuts it.
    flexDirection: { xs: "column-reverse", lg: "row" },
    flexWrap: { xs: "nowrap", lg: "wrap" },
    alignItems: { xs: "stretch", lg: "flex-start" },
    gap: theme.spacing[6],
  },
  tiles: {
    width: "100%",
    maxWidth: 452,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    gap: theme.spacing[3],
  },
  tile: {
    width: { xs: "100%", md: 220 },
    minHeight: { xs: 0, md: 132 },
    padding: theme.spacing[4],
    backgroundColor: theme.colors.surface1,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.xl,
    gap: theme.spacing[3],
  },
  tileHovered: {
    backgroundColor: theme.colors.surface2,
    borderColor: theme.colors.borderAccent,
  },
  tilePressed: {
    opacity: 0.85,
  },
  tileText: {
    gap: theme.spacing[1],
  },
  tileTitle: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.normal,
  },
  tileDescription: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.base,
    lineHeight: 18,
  },
  communityRow: {
    flexShrink: 0,
    paddingBottom: {
      xs: HEADER_INNER_HEIGHT_MOBILE + HEADER_TOP_PADDING_MOBILE + theme.spacing[2],
      md: HEADER_INNER_HEIGHT + theme.spacing[2],
    },
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 0,
  },
}));
