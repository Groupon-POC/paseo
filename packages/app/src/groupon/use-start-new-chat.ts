// Added for Groupon Desk (fork of Paseo, Apache-2.0): starting a chat that names no project, shared by the sidebar's "New chat" row and its keyboard shortcut; moving New chat to another Mac.

import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { router } from "expo-router";
import { useCallback, useMemo } from "react";
import { useToast } from "@/contexts/toast-context";
import {
  getHostRuntimeStore,
  useHostRuntimeConnectionStatuses,
  useHosts,
} from "@/runtime/host-runtime";
import { useActiveWorkspaceSelection } from "@/stores/navigation-active-workspace-store";
import { buildNewWorkspaceRoute } from "@/utils/host-routes";
import { useHubMachinesStore } from "./hub-sync";
import {
  MacSlowError,
  NEW_CHAT_DEADLINE_MS,
  newChatServerIds,
  startOnFirstAnsweringMac,
  withinDeadline,
} from "./new-chat-host-model";
import {
  cachedChatsProject,
  rememberChatsProject,
  useNewChatStore,
  useSlowMacServerIds,
} from "./new-chat-store";
import { type ChatsProject, ensureChatsProject } from "./project-less-chats";
import { GROUPON_CHATS, GROUPON_MAC_PICKER } from "./strings";
import { computerNameOf } from "./your-macs-model";

/**
 * The Mac's "No project": at once when the Mac answered before (asked again behind it), else its
 * answer within New chat's deadline. A missed deadline marks the Mac slow; a late answer clears it.
 */
function chatsProjectWithin(serverId: string, client: DaemonClient): Promise<ChatsProject> {
  const { markSlow, markAnswered } = useNewChatStore.getState();
  const request = ensureChatsProject(client).then((project) => {
    rememberChatsProject(serverId, project);
    markAnswered(serverId);
    return project;
  });
  const answer = withinDeadline(request, NEW_CHAT_DEADLINE_MS).catch((error: unknown) => {
    if (error instanceof MacSlowError) markSlow(serverId);
    throw error;
  });
  const cached = cachedChatsProject(serverId);
  if (!cached) return answer;
  answer.catch(() => {});
  return Promise.resolve(cached);
}

function useMacName(): (serverId: string) => string {
  const hosts = useHosts();
  return useCallback(
    (serverId: string) =>
      computerNameOf(useHubMachinesStore.getState().machines, serverId) ??
      hosts.find((host) => host.serverId === serverId)?.label ??
      GROUPON_MAC_PICKER.unknownMac,
    [hosts],
  );
}

/**
 * Opens New workspace on the "No project" project of the first Mac that answers in time, the Mac
 * in use first (`newChatServerIds`); a second start while one is on its way does nothing. Answers
 * whether a Mac was there to start it on.
 */
export function useStartNewChat(): {
  canStart: boolean;
  startNewChat: (onBeforeNavigate?: () => void) => Promise<void>;
} {
  const toast = useToast();
  const hosts = useHosts();
  const serverIds = useMemo(() => hosts.map((host) => host.serverId), [hosts]);
  const statuses = useHostRuntimeConnectionStatuses(serverIds);
  const slowServerIds = useSlowMacServerIds();
  const activeServerId = useActiveWorkspaceSelection()?.serverId ?? null;
  const candidates = useMemo(
    () => newChatServerIds(activeServerId, serverIds, statuses, slowServerIds),
    [activeServerId, serverIds, slowServerIds, statuses],
  );
  const macName = useMacName();

  const startNewChat = useCallback(
    async (onBeforeNavigate?: () => void) => {
      const { starting, setStarting } = useNewChatStore.getState();
      if (starting) return;
      setStarting(true);
      try {
        const result = await startOnFirstAnsweringMac(candidates, (serverId) => {
          const client = getHostRuntimeStore().getClient(serverId);
          return client ? chatsProjectWithin(serverId, client) : null;
        });
        if (result.kind === "noMac") {
          toast.error(GROUPON_CHATS.noHost);
          return;
        }
        if (result.kind === "slow") {
          toast.error(GROUPON_CHATS.slow(macName(result.slowServerId)));
          return;
        }
        if (result.kind === "failed") {
          toast.error(
            result.error instanceof Error ? result.error.message : GROUPON_CHATS.startFailed,
          );
          return;
        }
        onBeforeNavigate?.();
        router.push(
          buildNewWorkspaceRoute({
            serverId: result.serverId,
            sourceDirectory: result.project.rootPath,
            projectId: result.project.projectId,
          }),
        );
        if (result.slowServerId) {
          toast.show(
            GROUPON_CHATS.slowFallback(macName(result.slowServerId), macName(result.serverId)),
            { variant: "warning" },
          );
        }
      } finally {
        setStarting(false);
      }
    },
    [candidates, macName, toast],
  );

  return { canStart: hosts.length > 0, startNewChat };
}

/**
 * New chat moved to another Mac: reopens on that Mac's own "No project", made there when the Mac
 * has none yet, since the chats folder of one Mac does not exist on another. The draft stays.
 */
export function useMoveNewChat(): (serverId: string, draftId?: string) => Promise<void> {
  const toast = useToast();
  const macName = useMacName();
  return useCallback(
    async (serverId: string, draftId?: string) => {
      const { starting, setStarting } = useNewChatStore.getState();
      if (starting) return;
      const client = getHostRuntimeStore().getClient(serverId);
      if (!client) {
        toast.error(GROUPON_CHATS.noHost);
        return;
      }
      setStarting(true);
      try {
        const project = await chatsProjectWithin(serverId, client);
        router.replace(
          buildNewWorkspaceRoute({
            serverId,
            sourceDirectory: project.rootPath,
            projectId: project.projectId,
            draftId,
          }),
        );
      } catch (error) {
        if (error instanceof MacSlowError) {
          toast.error(GROUPON_CHATS.slow(macName(serverId)));
          return;
        }
        toast.error(error instanceof Error ? error.message : GROUPON_CHATS.startFailed);
      } finally {
        setStarting(false);
      }
    },
    [macName, toast],
  );
}
