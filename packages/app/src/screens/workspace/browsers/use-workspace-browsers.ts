// Added for Groupon Desk (fork of Paseo, Apache-2.0): the workspace's browser tabs as the daemon lists them, opened and closed through it (the terminals hook, for browsers).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import type { BrowserTabInfo } from "@getpaseo/protocol/messages";
import { useReplicaQuery } from "@/data/query";
import { workspaceBrowsersPushRoute } from "@/data/push-router";
import {
  buildBrowsersQueryKey,
  canListWorkspaceBrowsers,
  type BrowserListTabsPayload,
  forgetConfirmedCloses,
  hideClosedBrowsers,
  upsertCreatedBrowserPayload,
} from "@/screens/workspace/browsers/state";

export type BrowserTabDestination =
  | { kind: "open"; paneId?: string }
  | { kind: "replace"; tabId: string };

interface PendingBrowserCreateInput {
  destination: BrowserTabDestination;
  url?: string;
}

interface UseWorkspaceBrowsersInput {
  /** The daemon hosts browser tabs and this session may drive them (`availability.ts`). */
  available: boolean;
  client: DaemonClient | null;
  isConnected: boolean;
  isRouteFocused: boolean;
  normalizedServerId: string;
  normalizedWorkspaceId: string;
  workspaceDirectory: string | null;
  onBrowserCreated: (input: { browserId: string; destination: BrowserTabDestination }) => void;
  onBrowserCreateQueued: () => void;
  onBrowserCreateFailed: (reason: string) => void;
}

const NOT_CONNECTED =
  "This computer is not connected. Open Groupon Desk on it, then try Browser again.";
const NOT_READY =
  "The workspace is not ready. Check this computer's connection and try Browser again.";
const EMPTY_TABS: BrowserTabInfo[] = [];

export function useWorkspaceBrowsers(input: UseWorkspaceBrowsersInput) {
  const {
    available,
    client,
    isConnected,
    isRouteFocused,
    normalizedServerId,
    normalizedWorkspaceId,
    workspaceDirectory,
    onBrowserCreated,
    onBrowserCreateQueued,
    onBrowserCreateFailed,
  } = input;
  const queryClient = useQueryClient();
  const [queuedCreate, setQueuedCreate] = useState<{
    input: PendingBrowserCreateInput;
    serverId: string;
    workspaceId: string;
  } | null>(null);
  const pendingCreateInput =
    queuedCreate?.serverId === normalizedServerId &&
    queuedCreate.workspaceId === normalizedWorkspaceId
      ? queuedCreate.input
      : null;
  const setPendingCreateInput = useCallback(
    (nextInput: PendingBrowserCreateInput | null) => {
      setQueuedCreate(
        nextInput
          ? { input: nextInput, serverId: normalizedServerId, workspaceId: normalizedWorkspaceId }
          : null,
      );
    },
    [normalizedServerId, normalizedWorkspaceId],
  );
  const [createError, setCreateError] = useState<string | null>(null);
  const reportFailure = useCallback(
    (reason: string) => {
      setCreateError(reason);
      onBrowserCreateFailed(reason);
    },
    [onBrowserCreateFailed],
  );
  useEffect(() => {
    setPendingCreateInput(null);
    setCreateError(null);
  }, [normalizedServerId, normalizedWorkspaceId, setPendingCreateInput]);
  useEffect(() => {
    if (!pendingCreateInput) return;
    const timer = setTimeout(() => {
      setPendingCreateInput(null);
      reportFailure(NOT_READY);
    }, 15_000);
    return () => clearTimeout(timer);
  }, [pendingCreateInput, reportFailure, setPendingCreateInput]);

  const canListNow = useMemo(
    () =>
      canListWorkspaceBrowsers({
        available,
        isRouteFocused,
        client,
        isConnected,
        workspaceId: normalizedWorkspaceId,
      }),
    [available, client, isConnected, isRouteFocused, normalizedWorkspaceId],
  );
  const queryKey = useMemo(
    () => buildBrowsersQueryKey(normalizedServerId, normalizedWorkspaceId || null),
    [normalizedServerId, normalizedWorkspaceId],
  );

  const query = useReplicaQuery({
    queryKey,
    enabled: canListNow,
    pushEvent: "browser.tabs.changed",
    meta: workspaceBrowsersPushRoute({
      enabled: canListNow,
      serverId: normalizedServerId,
      workspaceId: normalizedWorkspaceId,
    }),
    queryFn: async () => {
      if (!client) {
        throw new Error(NOT_CONNECTED);
      }
      return await client.listBrowserTabs(normalizedWorkspaceId);
    },
  });
  const listedTabs = query.data?.tabs ?? EMPTY_TABS;
  const [closedBrowserIds, setClosedBrowserIds] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setClosedBrowserIds(new Set());
  }, [normalizedServerId, normalizedWorkspaceId]);
  useEffect(() => {
    setClosedBrowserIds(forgetConfirmedCloses(listedTabs.map((tab) => tab.id)));
  }, [listedTabs]);
  const tabs = useMemo(
    () => hideClosedBrowsers(listedTabs, closedBrowserIds),
    [closedBrowserIds, listedTabs],
  );
  const tabsById = useMemo(() => new Map(tabs.map((tab) => [tab.id, tab] as const)), [tabs]);
  const knownBrowserIds = useMemo(() => tabs.map((tab) => tab.id), [tabs]);

  const createMutation = useMutation({
    mutationFn: async (createInput: PendingBrowserCreateInput) => {
      if (!client) {
        throw new Error(NOT_CONNECTED);
      }
      const payload = await client.createBrowserTab({
        workspaceId: normalizedWorkspaceId,
        ...(workspaceDirectory ? { cwd: workspaceDirectory } : {}),
        ...(createInput.url ? { url: createInput.url } : {}),
      });
      if (!payload.tab) {
        throw new Error(payload.error || "The computer did not open a browser tab. Try again.");
      }
      return payload.tab;
    },
    onSuccess: (tab, createInput) => {
      queryClient.setQueryData<BrowserListTabsPayload>(queryKey, (current) =>
        upsertCreatedBrowserPayload({ current, tab, workspaceId: normalizedWorkspaceId }),
      );
      onBrowserCreated({ browserId: tab.id, destination: createInput.destination });
    },
    onError: (error: unknown) => {
      reportFailure(error instanceof Error ? error.message : String(error));
    },
  });

  useEffect(() => {
    if (!pendingCreateInput) {
      return;
    }
    if (!isConnected || !client) {
      setPendingCreateInput(null);
      reportFailure(NOT_CONNECTED);
      return;
    }
    if (canListNow && !createMutation.isPending) {
      const pendingInput = pendingCreateInput;
      setPendingCreateInput(null);
      createMutation.mutate(pendingInput);
    }
  }, [
    canListNow,
    client,
    createMutation,
    isConnected,
    pendingCreateInput,
    reportFailure,
    setPendingCreateInput,
  ]);

  const createBrowserTab = useCallback(
    (createInput: PendingBrowserCreateInput) => {
      if (createMutation.isPending || pendingCreateInput) {
        return;
      }
      setCreateError(null);
      if (!isConnected || !client) {
        reportFailure(NOT_CONNECTED);
        return;
      }
      if (canListNow) {
        createMutation.mutate(createInput);
        return;
      }
      setPendingCreateInput(createInput);
      onBrowserCreateQueued();
    },
    [
      canListNow,
      client,
      createMutation,
      isConnected,
      onBrowserCreateQueued,
      pendingCreateInput,
      reportFailure,
      setPendingCreateInput,
    ],
  );

  const closeBrowserTab = useCallback(
    (browserId: string) => {
      setClosedBrowserIds((current) => new Set(current).add(browserId));
      if (!client) return;
      void (async () => {
        const payload = await client.closeBrowserTab(browserId);
        if (payload.success) return;
        setClosedBrowserIds((current) => {
          const next = new Set(current);
          next.delete(browserId);
          return next;
        });
        await queryClient.invalidateQueries({ queryKey });
      })();
    },
    [client, queryClient, queryKey],
  );

  return {
    browsersHydrated: query.isSuccess,
    closeBrowserTab,
    createBrowserTab,
    createError,
    hasActivePendingBrowserCreate: createMutation.isPending || pendingCreateInput !== null,
    knownBrowserIds,
    pendingCreateInput,
    /** Every listed tab stands alone: nothing else owns a browser the way a script owns a terminal. */
    standaloneBrowserIds: knownBrowserIds,
    tabs,
    tabsById,
  };
}
