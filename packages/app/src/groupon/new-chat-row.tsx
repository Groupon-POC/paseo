// Added for Groupon Desk (fork of Paseo, Apache-2.0): "New chat" at the top of the sidebar, a chat that names no project; its keyboard shortcut shows on hover.

import { MessageSquarePlus } from "lucide-react-native";
import { memo, useCallback } from "react";
import { withUnistyles } from "react-native-unistyles";
import { SidebarHeaderRow } from "@/components/sidebar/sidebar-header-row";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useShortcutKeys } from "@/hooks/use-shortcut-keys";
import type { Theme } from "@/styles/theme";
import { useNewChatStore } from "./new-chat-store";
import { GROUPON_CHATS } from "./strings";
import { useStartNewChat } from "./use-start-new-chat";

const ThemedLoadingSpinner = withUnistyles(LoadingSpinner);
const mutedColor = (theme: Theme) => ({ color: theme.colors.foregroundMuted });
const startingSpinner = <ThemedLoadingSpinner uniProps={mutedColor} />;

/** Opens New workspace on the "No project" project of the Mac in use, or the first one that answers; spins while it waits. */
export const SidebarNewChatRow = memo(function SidebarNewChatRow({
  onBeforeNavigate,
}: {
  onBeforeNavigate?: () => void;
}) {
  const { startNewChat } = useStartNewChat();
  const shortcutKeys = useShortcutKeys("new-chat");
  const starting = useNewChatStore((state) => state.starting);
  const handlePress = useCallback(() => {
    void startNewChat(onBeforeNavigate);
  }, [onBeforeNavigate, startNewChat]);

  return (
    <SidebarHeaderRow
      icon={MessageSquarePlus}
      label={GROUPON_CHATS.newChat}
      onPress={handlePress}
      shortcutKeys={shortcutKeys}
      trailing={starting ? startingSpinner : undefined}
      testID="sidebar-global-new-chat"
      variant="compact"
    />
  );
});
