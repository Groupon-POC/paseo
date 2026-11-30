/** @vitest-environment jsdom */
// Added for Groupon Desk (fork of Paseo, Apache-2.0): a browser tab opens through the daemon, waits for the computer, and reports a refusal.
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import React, { type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildBrowsersQueryKey } from "./state";
import { useWorkspaceBrowsers } from "./use-workspace-browsers";

vi.mock("@/data/query", () => ({ useReplicaQuery: () => ({ data: undefined, isSuccess: false }) }));
vi.mock("@/data/push-router", () => ({ workspaceBrowsersPushRoute: () => ({}) }));

const createdTab = {
  id: "browser-1",
  workspaceId: "workspace-b",
  url: "https://example.com/",
  title: "",
  isLoading: true,
  canGoBack: false,
  canGoForward: false,
  faviconUrl: null,
  lastError: null,
  viewport: { mode: "responsive" as const },
  pageSize: null,
  createdAt: 1,
};

function setup(overrides: { isConnected?: boolean; isRouteFocused?: boolean } = {}) {
  const create = vi.fn().mockResolvedValue({ tab: createdTab, error: null, requestId: "r" });
  const close = vi.fn().mockResolvedValue({ success: true, error: null, browserId: "browser-1" });
  const input = {
    available: true,
    client: { createBrowserTab: create, closeBrowserTab: close } as unknown as DaemonClient,
    isConnected: true,
    isRouteFocused: true,
    normalizedServerId: "mac-b",
    normalizedWorkspaceId: "workspace-b",
    workspaceDirectory: "/repo",
    onBrowserCreated: vi.fn(),
    onBrowserCreateQueued: vi.fn(),
    onBrowserCreateFailed: vi.fn(),
    ...overrides,
  };
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return {
    ...renderHook((props) => useWorkspaceBrowsers(props), { initialProps: input, wrapper }),
    input,
    create,
    close,
    queryClient,
  };
}
const launch = { destination: { kind: "replace" as const, tabId: "new-tab" } };
afterEach(() => vi.useRealTimers());

describe("workspace browser tabs through the daemon", () => {
  it("opens a tab on the daemon with the workspace's folder and the asked address", async () => {
    const { result, input, create, queryClient } = setup();
    act(() => result.current.createBrowserTab({ ...launch, url: "https://example.com/" }));
    await waitFor(() =>
      expect(input.onBrowserCreated).toHaveBeenCalledWith({
        browserId: "browser-1",
        destination: launch.destination,
      }),
    );
    expect(create).toHaveBeenCalledWith({
      workspaceId: "workspace-b",
      cwd: "/repo",
      url: "https://example.com/",
    });
    expect(queryClient.getQueryData(buildBrowsersQueryKey("mac-b", "workspace-b"))).toMatchObject({
      tabs: [createdTab],
    });
    expect(result.current.hasActivePendingBrowserCreate).toBe(false);
  });

  it("explains an offline computer at once, then opens after it reconnects", async () => {
    const { result, rerender, input, create } = setup({ isConnected: false });
    act(() => result.current.createBrowserTab(launch));
    expect(result.current.createError).toContain("not connected");
    expect(input.onBrowserCreateFailed).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
    rerender({ ...input, isConnected: true });
    act(() => result.current.createBrowserTab(launch));
    await waitFor(() => expect(input.onBrowserCreated).toHaveBeenCalledTimes(1));
    expect(result.current.createError).toBeNull();
  });

  it("keeps the daemon's refusal visible and allows another attempt", async () => {
    const { result, create } = setup();
    create.mockResolvedValueOnce({
      tab: null,
      error: "Chromium is not installed.",
      requestId: "r",
    });
    act(() => result.current.createBrowserTab(launch));
    await waitFor(() => expect(result.current.createError).toBe("Chromium is not installed."));
    expect(result.current.hasActivePendingBrowserCreate).toBe(false);
    act(() => result.current.createBrowserTab(launch));
    await waitFor(() => expect(result.current.createError).toBeNull());
  });

  it("queues while the route is not focused and gives up after fifteen seconds", () => {
    vi.useFakeTimers();
    const { result, input, create } = setup({ isRouteFocused: false });
    act(() => result.current.createBrowserTab(launch));
    expect(result.current.hasActivePendingBrowserCreate).toBe(true);
    expect(input.onBrowserCreateQueued).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(15_000));
    expect(result.current.hasActivePendingBrowserCreate).toBe(false);
    expect(result.current.createError).toContain("not ready");
  });

  it("drops a closed tab from the cache before the daemon answers", async () => {
    const { result, close, queryClient } = setup();
    act(() => result.current.createBrowserTab(launch));
    await waitFor(() =>
      expect(queryClient.getQueryData(buildBrowsersQueryKey("mac-b", "workspace-b"))).toBeTruthy(),
    );
    act(() => result.current.closeBrowserTab("browser-1"));
    expect(queryClient.getQueryData(buildBrowsersQueryKey("mac-b", "workspace-b"))).toMatchObject({
      tabs: [],
    });
    expect(close).toHaveBeenCalledWith("browser-1");
  });
});
