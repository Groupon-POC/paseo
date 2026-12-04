// Added for Groupon Desk (fork of Paseo, Apache-2.0): New chat's shared state: a start on its way, the Macs slow to answer, each Mac's "No project".

import { useMemo } from "react";
import { create } from "zustand";
import { SLOW_MAC_TTL_MS } from "./new-chat-host-model";
import type { ChatsProject } from "./project-less-chats";

interface NewChatState {
  /** A start or a move is waiting for a Mac: the sidebar row spins and further presses wait. */
  starting: boolean;
  /** Macs that missed New chat's deadline, by server id, until they answer or the mark runs out. */
  slowUntil: Record<string, number>;
  setStarting: (starting: boolean) => void;
  markSlow: (serverId: string) => void;
  markAnswered: (serverId: string) => void;
}

const expiryTimers = new Map<string, ReturnType<typeof setTimeout>>();

function withoutKey(record: Record<string, number>, key: string): Record<string, number> {
  const { [key]: _removed, ...rest } = record;
  return rest;
}

export const useNewChatStore = create<NewChatState>((set, get) => ({
  starting: false,
  slowUntil: {},
  setStarting: (starting) => set({ starting }),
  markSlow: (serverId) => {
    clearTimeout(expiryTimers.get(serverId));
    expiryTimers.set(
      serverId,
      setTimeout(() => get().markAnswered(serverId), SLOW_MAC_TTL_MS),
    );
    set((state) => ({
      slowUntil: { ...state.slowUntil, [serverId]: Date.now() + SLOW_MAC_TTL_MS },
    }));
  },
  markAnswered: (serverId) => {
    clearTimeout(expiryTimers.get(serverId));
    expiryTimers.delete(serverId);
    if (!(serverId in get().slowUntil)) return;
    set((state) => ({ slowUntil: withoutKey(state.slowUntil, serverId) }));
  },
}));

export function useSlowMacServerIds(): ReadonlySet<string> {
  const slowUntil = useNewChatStore((state) => state.slowUntil);
  return useMemo(() => new Set(Object.keys(slowUntil)), [slowUntil]);
}

/** Each Mac's "No project" once it answered, so the next New chat there opens with no wait. */
const chatsProjects = new Map<string, ChatsProject>();

export function cachedChatsProject(serverId: string): ChatsProject | null {
  return chatsProjects.get(serverId) ?? null;
}

export function rememberChatsProject(serverId: string, project: ChatsProject): void {
  chatsProjects.set(serverId, project);
}
