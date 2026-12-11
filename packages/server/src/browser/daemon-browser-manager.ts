// Added for Groupon Desk (fork of Paseo, Apache-2.0): the daemon's browser tabs: pages of one browser behind the runtime interface (headless Chromium, or the work window on this Mac hosting them as its webviews), tabs that outlive every window, their pages opened on first use, their frames streamed to viewers; a workspace's tabs close when it is archived or removed, and on start the stored tabs of workspaces gone meanwhile close too.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Logger } from "pino";
import { z } from "zod";
import type {
  BrowserAutomationConsoleLogEntry,
  BrowserAutomationDialogEvent,
} from "@getpaseo/protocol/browser-automation/rpc-schemas";
import type {
  BrowserInputEvent,
  BrowserNavigateAction,
  BrowserTabInfo,
  BrowserTabViewport,
} from "@getpaseo/protocol/messages";
import { writeJsonFileAtomic } from "../server/atomic-file.js";
import type { FileBackedWorkspaceRegistry } from "../server/workspace-registry.js";
import { CdpSessionQueue } from "./automation/cdp-session-queue.js";
import { dialogAcceptValue, handledDialogEvent } from "./automation/dialog-handling.js";
import type { TabContents } from "./automation/service.js";
import type {
  DaemonBrowserCapabilityState,
  DaemonBrowserInstance,
  DaemonBrowserPage,
  DaemonBrowserRuntime,
  DaemonCdpSession,
} from "./browser-runtime.js";
import {
  isAllowedBrowserUrl,
  loggableBrowserUrl,
  resolveBrowserTabUrl,
  sanitizedErrorMessage,
} from "./browser-url.js";
import { viewerInputToCdp } from "./input-mapping.js";
import { readJpegSize } from "./jpeg-size.js";
import { createDaemonTabContents } from "./playwright-tab-contents.js";

const BrowserTabViewportSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("responsive") }),
  z.object({
    mode: z.literal("fixed"),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
]);

const PersistedTabSchema = z.object({
  browserId: z.string().min(1),
  workspaceId: z.string().min(1),
  cwd: z.string().optional(),
  url: z.string(),
  viewport: BrowserTabViewportSchema,
  createdAt: z.number(),
});

const PersistedTabsFileSchema = z.object({
  version: z.literal(1),
  tabs: z.array(PersistedTabSchema),
});

type PersistedTab = z.infer<typeof PersistedTabSchema>;

export const BROWSER_TABS_FILE_NAME = "browsers.json";
const TABS_CHANGED_COALESCE_MS = 50;
const MAX_CONSOLE_MESSAGES_PER_TAB = 200;
const DEFAULT_PAGE_SIZE = { width: 1280, height: 800 };
const MAX_DEVICE_SCALE_FACTOR = 2;
const MAX_PAGE_DIMENSION = 10_000;
export const MAX_BROWSER_TABS = 24;
const FAVICON_SCRIPT =
  '(() => { const link = document.querySelector(\'link[rel~="icon"]\'); if (link && link.href) return link.href; return location.protocol.startsWith("http") ? new URL("/favicon.ico", location.href).href : null; })()';

export interface DaemonBrowserViewerSize {
  width: number;
  height: number;
  deviceScaleFactor?: number;
}

export interface DaemonBrowserScreencastFrame {
  image: Uint8Array;
  width: number;
  height: number;
  deviceWidth: number;
  deviceHeight: number;
  deviceScaleFactor: number;
  pageScaleFactor?: number;
  scrollOffsetX?: number;
  scrollOffsetY?: number;
  timestamp: number;
}

export interface DaemonBrowserScreencastRequest {
  maxWidth: number;
  maxHeight: number;
  quality: number;
}

export interface DaemonBrowserScreencastViewer extends DaemonBrowserScreencastRequest {
  onFrame(frame: DaemonBrowserScreencastFrame): void;
  onEnded(reason: string): void;
}

export interface DaemonBrowserScreencastHandle {
  update(request: DaemonBrowserScreencastRequest): Promise<void>;
  remove(): Promise<void>;
}

/** What the manager reads of the workspace registry: its records, and their archiving and removal. */
export type BrowserTabsWorkspaceRegistry = Pick<
  FileBackedWorkspaceRegistry,
  "list" | "subscribeToMutations"
>;

export interface DaemonBrowserManagerOptions {
  paseoHome: string;
  logger: Logger;
  runtime: DaemonBrowserRuntime;
  now?: () => number;
}

export class BrowserTabNotFoundError extends Error {
  public constructor(browserId: string) {
    super(`Browser tab ${browserId} not found`);
    this.name = "BrowserTabNotFoundError";
  }
}

interface LiveTab {
  page: DaemonBrowserPage;
  cdp: DaemonCdpSession;
  cdpQueue: CdpSessionQueue;
  /**
   * Pointer moves are coalesced: one in flight, the newest waiting; a button or wheel event
   * waits for the moves before it. The chain settles when no move is left.
   */
  moveChain: Promise<void>;
  moveInFlight: boolean;
  pendingMove: Record<string, unknown> | null;
}

interface ScreencastState {
  viewers: Map<symbol, DaemonBrowserScreencastViewer>;
  running: DaemonBrowserScreencastRequest | null;
  reconcile: Promise<void>;
  /** The newest picture of the live page, what a viewer joining later sees at once. */
  lastFrame: DaemonBrowserScreencastFrame | null;
}

interface TabState {
  record: PersistedTab;
  numericId: number;
  live: LiveTab | null;
  preparing: Promise<LiveTab> | null;
  closing: boolean;
  title: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  faviconUrl: string | null;
  lastError: string | null;
  pageSize: { width: number; height: number } | null;
  deviceScaleFactor: number;
  viewerSize: DaemonBrowserViewerSize | null;
  lastUsedAt: number;
  consoleMessages: BrowserAutomationConsoleLogEntry[];
  dialogCollectors: BrowserAutomationDialogEvent[][];
  screencast: ScreencastState;
  /** Logged once per tab: popups are closed, the daemon's browser has one page per tab. */
  popupRefused: boolean;
}

export class DaemonBrowserManager {
  private readonly paseoHome: string;
  private readonly logger: Logger;
  private readonly runtime: DaemonBrowserRuntime;
  private readonly now: () => number;
  private readonly tabs = new Map<string, TabState>();
  private readonly tabsFile: string;
  private browser: Promise<DaemonBrowserInstance> | null = null;
  private browserGeneration = 0;
  private browserGoneMessage = "The browser exited; the tab opens again on its next use.";
  private closed = false;
  private nextNumericId = 1;
  private persistQueue: Promise<void> = Promise.resolve();
  private readonly changedListeners = new Map<string, Set<() => void>>();
  private readonly changedTimers = new Map<string, ReturnType<typeof setTimeout>>();

  public constructor(options: DaemonBrowserManagerOptions) {
    this.paseoHome = options.paseoHome;
    this.logger = options.logger;
    this.runtime = options.runtime;
    this.now = options.now ?? (() => Date.now());
    this.tabsFile = join(this.paseoHome, BROWSER_TABS_FILE_NAME);
    for (const record of this.loadPersistedTabs()) {
      this.tabs.set(record.browserId, this.createTabState(record));
    }
  }

  public capabilityState(): DaemonBrowserCapabilityState {
    return this.runtime.capabilityState();
  }

  public listTabs(workspaceId: string): BrowserTabInfo[] {
    return [...this.tabs.values()]
      .filter((tab) => tab.record.workspaceId === workspaceId)
      .sort((left, right) => left.record.createdAt - right.record.createdAt)
      .map((tab) => this.toTabInfo(tab));
  }

  public getTab(browserId: string): BrowserTabInfo | null {
    const tab = this.tabs.get(browserId);
    return tab ? this.toTabInfo(tab) : null;
  }

  public getBrowserWorkspaceId(browserId: string): string | null {
    return this.tabs.get(browserId)?.record.workspaceId ?? null;
  }

  /** The tab of the workspace used last: the one an agent command without a target means. */
  public getWorkspaceActiveBrowserId(workspaceId: string): string | null {
    let active: TabState | null = null;
    for (const tab of this.tabs.values()) {
      if (tab.record.workspaceId !== workspaceId) continue;
      if (!active || tab.lastUsedAt > active.lastUsedAt) active = tab;
    }
    return active?.record.browserId ?? null;
  }

  public onTabsChanged(workspaceId: string, listener: () => void): () => void {
    let listeners = this.changedListeners.get(workspaceId);
    if (!listeners) {
      listeners = new Set();
      this.changedListeners.set(workspaceId, listeners);
    }
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) this.changedListeners.delete(workspaceId);
    };
  }

  public async createTab(input: {
    workspaceId: string;
    cwd?: string;
    url?: string;
  }): Promise<BrowserTabInfo> {
    if (this.tabs.size >= MAX_BROWSER_TABS) {
      throw new Error(
        `Too many browser tabs open on this Mac (${MAX_BROWSER_TABS}); close one first`,
      );
    }
    const url = resolveBrowserTabUrl(input.url);
    const record: PersistedTab = {
      browserId: randomUUID(),
      workspaceId: input.workspaceId,
      ...(input.cwd ? { cwd: input.cwd } : {}),
      url,
      viewport: { mode: "responsive" },
      createdAt: this.now(),
    };
    const tab = this.createTabState(record);
    this.tabs.set(record.browserId, tab);
    this.persist();
    this.logger.info(
      {
        browserId: record.browserId,
        workspaceId: record.workspaceId,
        url: loggableBrowserUrl(url),
      },
      "daemon_browser_tab_created",
    );
    try {
      await this.ensureLive(tab);
    } catch (error) {
      tab.lastError = errorMessage(error);
    }
    this.markChanged(record.workspaceId);
    return this.toTabInfo(tab);
  }

  public async closeTab(browserId: string): Promise<void> {
    const tab = this.tabs.get(browserId);
    if (!tab) throw new BrowserTabNotFoundError(browserId);
    await this.closeTabs([tab]);
  }

  /**
   * Ties the tabs to their workspaces, once the registry is loaded: archiving or removing a
   * workspace closes its tabs, and the stored tabs of workspaces archived or removed while the
   * daemon was down close now. Every tab counts against the cap, so a tab left behind by a
   * workspace nobody sees takes a place nobody can free. The returned function stops following.
   */
  public async followWorkspaces(registry: BrowserTabsWorkspaceRegistry): Promise<() => void> {
    const unsubscribe = registry.subscribeToMutations((mutation) => {
      if (mutation.kind === "upsert") return;
      // The tabs leave at once; their pages close in the background, so a window slow to
      // answer never holds up the archiving.
      void this.closeTabs(this.tabsWhere((workspaceId) => workspaceId === mutation.workspaceId));
    });
    const workspaces = await registry.list();
    // A registry that failed to load reads as empty: it says nothing about which workspaces left.
    if (workspaces.length > 0) {
      const active = new Set(
        workspaces
          .filter((workspace) => !workspace.archivedAt)
          .map((workspace) => workspace.workspaceId),
      );
      const stale = this.tabsWhere((workspaceId) => !active.has(workspaceId));
      if (stale.length > 0) {
        this.logger.info(
          { closed: stale.length, kept: this.tabs.size - stale.length },
          "daemon_browser_stale_workspace_tabs_closed",
        );
      }
      await this.closeTabs(stale);
    }
    return unsubscribe;
  }

  private tabsWhere(matches: (workspaceId: string) => boolean): TabState[] {
    return [...this.tabs.values()].filter((tab) => matches(tab.record.workspaceId));
  }

  /** Drops the tabs and writes the file at once; then closes their pages and tells their viewers. */
  private async closeTabs(tabs: readonly TabState[]): Promise<void> {
    if (tabs.length === 0) return;
    for (const tab of tabs) {
      tab.closing = true;
      this.tabs.delete(tab.record.browserId);
    }
    this.persist();
    await Promise.all(
      tabs.map(async (tab) => {
        this.endScreencast(tab, "closed");
        const live = tab.live;
        tab.live = null;
        if (live) {
          await live.cdp.detach().catch(() => undefined);
          await live.page.close().catch(() => undefined);
        }
        this.logger.info(
          { browserId: tab.record.browserId, workspaceId: tab.record.workspaceId },
          "daemon_browser_tab_closed",
        );
        this.markChanged(tab.record.workspaceId);
      }),
    );
  }

  public async navigate(
    browserId: string,
    action: BrowserNavigateAction,
    url?: string,
  ): Promise<void> {
    const tab = this.requireTab(browserId);
    tab.lastUsedAt = this.now();
    const live = await this.ensureLive(tab);
    switch (action) {
      case "url":
        this.startNavigation(tab, resolveBrowserTabUrl(url));
        return;
      case "back":
        this.trackNavigation(tab, live.page.goBack());
        return;
      case "forward":
        this.trackNavigation(tab, live.page.goForward());
        return;
      case "reload":
        this.trackNavigation(tab, live.page.reload());
        return;
      case "stop":
        await live.cdp.send("Page.stopLoading");
        tab.isLoading = false;
        this.markChanged(tab.record.workspaceId);
        return;
    }
  }

  public async setViewport(browserId: string, viewport: BrowserTabViewport): Promise<void> {
    const tab = this.requireTab(browserId);
    tab.record.viewport = viewport;
    this.persist();
    if (tab.live) await this.applyMetrics(tab, tab.live);
    this.markChanged(tab.record.workspaceId);
  }

  /** In responsive mode the latest viewer's pane is the page's size; a fixed viewport ignores it. */
  public async setViewerSize(browserId: string, size: DaemonBrowserViewerSize): Promise<void> {
    const tab = this.requireTab(browserId);
    tab.viewerSize = size;
    if (tab.live) await this.applyMetrics(tab, tab.live);
    this.markChanged(tab.record.workspaceId);
  }

  public async dispatchInput(browserId: string, event: BrowserInputEvent): Promise<void> {
    if (event.type === "viewer_size") {
      await this.setViewerSize(browserId, {
        width: event.width,
        height: event.height,
        ...(event.deviceScaleFactor !== undefined
          ? { deviceScaleFactor: event.deviceScaleFactor }
          : {}),
      });
      return;
    }
    const command = viewerInputToCdp(event);
    if (!command) return;
    const tab = this.requireTab(browserId);
    tab.lastUsedAt = this.now();
    const live = await this.ensureLive(tab);
    if (event.type === "mouse" && event.action === "move") {
      live.pendingMove = command.params;
      await this.pumpMoves(tab, live);
      return;
    }
    if (event.type === "mouse" || event.type === "wheel") await live.moveChain;
    await live.cdpQueue.run(() => live.cdp.send(command.method, command.params));
  }

  /** Sends the pending move, and whatever replaces it meanwhile, one at a time. */
  private pumpMoves(tab: TabState, live: LiveTab): Promise<void> {
    if (live.moveInFlight) return live.moveChain;
    live.moveInFlight = true;
    live.moveChain = (async () => {
      try {
        while (live.pendingMove && tab.live === live) {
          const params = live.pendingMove;
          live.pendingMove = null;
          try {
            await live.cdp.send("Input.dispatchMouseEvent", params);
          } catch (error) {
            this.logger.warn(
              { error: sanitizedErrorMessage(error), browserId: tab.record.browserId },
              "daemon_browser_input_failed",
            );
          }
        }
      } finally {
        live.moveInFlight = false;
      }
    })();
    return live.moveChain;
  }

  public async addScreencastViewer(
    browserId: string,
    viewer: DaemonBrowserScreencastViewer,
  ): Promise<DaemonBrowserScreencastHandle> {
    const tab = this.requireTab(browserId);
    tab.lastUsedAt = this.now();
    await this.ensureLive(tab);
    const key = Symbol("screencast-viewer");
    const current: DaemonBrowserScreencastViewer = { ...viewer };
    tab.screencast.viewers.set(key, current);
    try {
      await this.reconcileScreencast(tab);
    } catch (error) {
      tab.screencast.viewers.delete(key);
      throw error;
    }
    return {
      update: async (request) => {
        if (!tab.screencast.viewers.has(key)) return;
        tab.screencast.viewers.set(key, { ...current, ...request });
        await this.reconcileScreencast(tab);
      },
      remove: async () => {
        if (!tab.screencast.viewers.delete(key)) return;
        await this.reconcileScreencast(tab);
      },
    };
  }

  /** The newest frame of a tab whose page is open and has been streamed; null otherwise. */
  public getLastScreencastFrame(browserId: string): DaemonBrowserScreencastFrame | null {
    return this.tabs.get(browserId)?.screencast.lastFrame ?? null;
  }

  /** Opens the tab's page when it is not open yet; false when no such tab exists. */
  public async prepareTab(browserId: string): Promise<boolean> {
    const tab = this.tabs.get(browserId);
    if (!tab) return false;
    tab.lastUsedAt = this.now();
    try {
      await this.ensureLive(tab);
      return true;
    } catch (error) {
      tab.lastError = errorMessage(error);
      this.markChanged(tab.record.workspaceId);
      return false;
    }
  }

  /** The engine's view of a tab whose page is open; null for an unknown tab or one not opened yet. */
  public getTabContents(browserId: string): TabContents | null {
    const tab = this.tabs.get(browserId);
    if (!tab?.live) return null;
    const live = tab.live;
    return createDaemonTabContents({
      numericId: tab.numericId,
      page: live.page,
      cdp: live.cdp,
      cdpQueue: live.cdpQueue,
      url: () => tab.record.url,
      title: () => tab.title,
      canGoBack: () => tab.canGoBack,
      canGoForward: () => tab.canGoForward,
      isLoading: () => tab.isLoading,
      isClosed: () => tab.live !== live,
      pageSize: () => tab.pageSize,
      navigateTo: (url) => this.navigateAndWait(tab, url),
      goBack: () => this.trackNavigation(tab, live.page.goBack()),
      goForward: () => this.trackNavigation(tab, live.page.goForward()),
      reload: () => this.trackNavigation(tab, live.page.reload()),
      consoleMessages: () => [...tab.consoleMessages],
      captureDialogs: (task) => this.captureDialogs(tab, task),
      touch: () => {
        tab.lastUsedAt = this.now();
      },
      reportInputFailure: (error) =>
        this.logger.warn(
          { error: sanitizedErrorMessage(error), browserId: tab.record.browserId },
          "daemon_browser_input_failed",
        ),
    });
  }

  public async close(): Promise<void> {
    this.closed = true;
    for (const timer of this.changedTimers.values()) clearTimeout(timer);
    this.changedTimers.clear();
    for (const tab of this.tabs.values()) {
      this.endScreencast(tab, "daemon stopping");
      tab.live = null;
    }
    const browser = this.browser;
    this.browser = null;
    if (browser) {
      const instance = await browser.catch(() => null);
      await instance?.close().catch(() => undefined);
    }
    await this.persistQueue;
  }

  private createTabState(record: PersistedTab): TabState {
    return {
      record,
      numericId: this.nextNumericId++,
      live: null,
      preparing: null,
      closing: false,
      title: "",
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      faviconUrl: null,
      lastError: null,
      pageSize: null,
      deviceScaleFactor: 1,
      viewerSize: null,
      lastUsedAt: record.createdAt,
      consoleMessages: [],
      dialogCollectors: [],
      popupRefused: false,
      screencast: {
        viewers: new Map(),
        running: null,
        reconcile: Promise.resolve(),
        lastFrame: null,
      },
    };
  }

  private toTabInfo(tab: TabState): BrowserTabInfo {
    return {
      id: tab.record.browserId,
      workspaceId: tab.record.workspaceId,
      ...(tab.record.cwd ? { cwd: tab.record.cwd } : {}),
      url: tab.record.url,
      title: tab.title,
      isLoading: tab.isLoading,
      canGoBack: tab.canGoBack,
      canGoForward: tab.canGoForward,
      faviconUrl: tab.faviconUrl,
      lastError: tab.lastError,
      viewport: tab.record.viewport,
      pageSize: tab.pageSize,
      createdAt: tab.record.createdAt,
      pageHostClientId: tab.live?.page.hostClientId ?? null,
    };
  }

  private requireTab(browserId: string): TabState {
    const tab = this.tabs.get(browserId);
    if (!tab) throw new BrowserTabNotFoundError(browserId);
    return tab;
  }

  private loadPersistedTabs(): PersistedTab[] {
    let raw: string;
    try {
      raw = readFileSync(this.tabsFile, "utf8");
    } catch {
      return [];
    }
    try {
      const parsed = PersistedTabsFileSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        this.logger.warn({ path: this.tabsFile }, "daemon_browser_tabs_file_invalid");
        return [];
      }
      const records: PersistedTab[] = [];
      for (const record of parsed.data.tabs) {
        if (!isAllowedBrowserUrl(record.url)) {
          this.logger.warn(
            { browserId: record.browserId, protocol: record.url.split(":")[0] },
            "daemon_browser_persisted_url_refused",
          );
          record.url = "about:blank";
        }
        records.push(record);
      }
      return records;
    } catch {
      this.logger.warn({ path: this.tabsFile }, "daemon_browser_tabs_file_invalid");
      return [];
    }
  }

  private persist(): void {
    const snapshot = {
      version: 1 as const,
      tabs: [...this.tabs.values()].map((tab) => tab.record),
    };
    this.persistQueue = this.persistQueue
      .then(() => writeJsonFileAtomic(this.tabsFile, snapshot))
      .catch((error) => {
        this.logger.warn(
          { error: sanitizedErrorMessage(error), path: this.tabsFile },
          "daemon_browser_tabs_persist_failed",
        );
      });
  }

  /** The written file, settled: tests and shutdown wait on it. */
  public flushPersistence(): Promise<void> {
    return this.persistQueue;
  }

  private markChanged(workspaceId: string): void {
    if (this.closed || this.changedTimers.has(workspaceId)) return;
    this.changedTimers.set(
      workspaceId,
      setTimeout(() => {
        this.changedTimers.delete(workspaceId);
        for (const listener of this.changedListeners.get(workspaceId) ?? []) {
          try {
            listener();
          } catch (error) {
            this.logger.warn(
              { error: sanitizedErrorMessage(error), workspaceId },
              "daemon_browser_tabs_listener_failed",
            );
          }
        }
      }, TABS_CHANGED_COALESCE_MS),
    );
  }

  private ensureBrowser(): Promise<DaemonBrowserInstance> {
    if (this.closed) return Promise.reject(new Error("The daemon's browser is shut down"));
    if (this.browser) return this.browser;
    const generation = ++this.browserGeneration;
    const launch = (async () => {
      const launched = await this.runtime.launch();
      this.logger.info(
        {
          executable: launched.executable,
          headless: launched.headless,
          profilePath: launched.profilePath,
        },
        "daemon_browser_launched",
      );
      if (launched.instance.goneMessage) this.browserGoneMessage = launched.instance.goneMessage;
      launched.instance.onDisconnected(() => this.handleBrowserGone(generation));
      return launched.instance;
    })();
    this.browser = launch;
    launch.catch((error) => {
      if (this.browser === launch) this.browser = null;
      this.logger.error({ error: sanitizedErrorMessage(error) }, "daemon_browser_launch_failed");
    });
    return launch;
  }

  private handleBrowserGone(generation: number): void {
    if (generation !== this.browserGeneration || this.closed) return;
    this.browser = null;
    this.logger.warn({ tabs: this.tabs.size }, "daemon_browser_disconnected");
    for (const tab of this.tabs.values()) {
      if (!tab.live) continue;
      tab.live = null;
      tab.isLoading = false;
      tab.lastError = this.browserGoneMessage;
      this.endScreencast(tab, "browser exited");
      this.markChanged(tab.record.workspaceId);
    }
  }

  private ensureLive(tab: TabState): Promise<LiveTab> {
    if (tab.live) return Promise.resolve(tab.live);
    if (tab.preparing) return tab.preparing;
    const preparing = this.openPage(tab).finally(() => {
      if (tab.preparing === preparing) tab.preparing = null;
    });
    tab.preparing = preparing;
    return preparing;
  }

  private async openPage(tab: TabState): Promise<LiveTab> {
    const instance = await this.ensureBrowser();
    if (tab.closing) throw new BrowserTabNotFoundError(tab.record.browserId);
    const page = await instance.newPage({
      browserId: tab.record.browserId,
      workspaceId: tab.record.workspaceId,
      viewport: tab.record.viewport,
    });
    if (tab.closing) {
      await page.close().catch(() => undefined);
      throw new BrowserTabNotFoundError(tab.record.browserId);
    }
    try {
      const cdp = await page.createCdpSession();
      if (tab.closing) throw new BrowserTabNotFoundError(tab.record.browserId);
      const live: LiveTab = {
        page,
        cdp,
        cdpQueue: new CdpSessionQueue(),
        moveChain: Promise.resolve(),
        moveInFlight: false,
        pendingMove: null,
      };
      tab.live = live;
      tab.lastError = null;
      this.attachPageListeners(tab, live);
      cdp.on("Page.screencastFrame", (params) => this.handleScreencastFrame(tab, live, params));
      await cdp.send("Page.enable");
      if (instance.userAgent !== null) {
        await cdp.send("Emulation.setUserAgentOverride", { userAgent: instance.userAgent });
      }
      await this.applyMetrics(tab, live);
      if (tab.record.url !== "about:blank") {
        this.startNavigation(tab, tab.record.url);
      }
      return live;
    } catch (error) {
      tab.live = null;
      await page.close().catch(() => undefined);
      throw error;
    }
  }

  private attachPageListeners(tab: TabState, live: LiveTab): void {
    const stillLive = () => tab.live === live;
    live.page.on("navigated", (url) => {
      if (!stillLive()) return;
      if (tab.record.url !== url && isAllowedBrowserUrl(url)) {
        tab.record.url = url;
        this.persist();
      }
      void this.refreshHistory(tab, live);
      this.markChanged(tab.record.workspaceId);
    });
    live.page.on("domcontentloaded", () => {
      if (!stillLive()) return;
      void this.refreshTitle(tab, live);
    });
    live.page.on("load", () => {
      if (!stillLive()) return;
      tab.isLoading = false;
      void this.refreshTitle(tab, live);
      void this.refreshFavicon(tab, live);
      void this.refreshHistory(tab, live);
      this.markChanged(tab.record.workspaceId);
    });
    live.page.on("close", () => {
      if (!stillLive() || tab.closing) return;
      tab.live = null;
      tab.isLoading = false;
      tab.lastError = "The page was closed; the tab opens again on its next use.";
      this.endScreencast(tab, "page closed");
      this.markChanged(tab.record.workspaceId);
    });
    live.page.on("crash", () => {
      if (!stillLive()) return;
      this.logger.warn({ browserId: tab.record.browserId }, "daemon_browser_page_crashed");
      tab.lastError = "The page crashed.";
      tab.isLoading = false;
      this.endScreencast(tab, "page crashed");
      this.markChanged(tab.record.workspaceId);
    });
    live.page.on("console", (message) => {
      if (!stillLive()) return;
      const location = message.location();
      tab.consoleMessages.push({
        level: message.type(),
        message: message.text(),
        ...(location.url ? { source: location.url } : {}),
        line: location.lineNumber,
        timestamp: this.now(),
      });
      if (tab.consoleMessages.length > MAX_CONSOLE_MESSAGES_PER_TAB) {
        tab.consoleMessages.splice(0, tab.consoleMessages.length - MAX_CONSOLE_MESSAGES_PER_TAB);
      }
    });
    live.page.on("dialog", (dialog) => {
      const event = handledDialogEvent({
        type: dialog.type(),
        message: dialog.message(),
        defaultPrompt: dialog.defaultValue(),
      });
      for (const collector of tab.dialogCollectors) collector.push(event);
      const settle = dialogAcceptValue(event.type) ? dialog.accept() : dialog.dismiss();
      void settle.catch(() => undefined);
    });
    live.page.on("resized", (size) => {
      if (!stillLive()) return;
      const pageSize = { width: clampDimension(size.width), height: clampDimension(size.height) };
      const dpr = Math.min(Math.max(size.deviceScaleFactor, 1), MAX_DEVICE_SCALE_FACTOR);
      if (
        tab.pageSize?.width === pageSize.width &&
        tab.pageSize.height === pageSize.height &&
        tab.deviceScaleFactor === dpr
      ) {
        return;
      }
      tab.pageSize = pageSize;
      tab.deviceScaleFactor = dpr;
      this.markChanged(tab.record.workspaceId);
    });
    live.page.on("popup", (popup) => {
      if (!tab.popupRefused) {
        tab.popupRefused = true;
        this.logger.info({ browserId: tab.record.browserId }, "daemon_browser_popup_closed");
      }
      void popup.close().catch(() => undefined);
    });
  }

  private startNavigation(tab: TabState, url: string): void {
    const live = tab.live;
    if (!live) return;
    tab.isLoading = true;
    tab.lastError = null;
    this.markChanged(tab.record.workspaceId);
    this.trackNavigation(tab, live.page.goto(url));
  }

  private trackNavigation(tab: TabState, navigation: Promise<void>): void {
    tab.isLoading = true;
    this.markChanged(tab.record.workspaceId);
    void (async () => {
      try {
        await navigation;
      } catch (error) {
        tab.lastError = errorMessage(error);
      } finally {
        tab.isLoading = false;
        this.markChanged(tab.record.workspaceId);
      }
    })();
  }

  private async navigateAndWait(tab: TabState, url: string): Promise<void> {
    const live = await this.ensureLive(tab);
    tab.isLoading = true;
    tab.lastError = null;
    this.markChanged(tab.record.workspaceId);
    try {
      await live.page.goto(url);
    } catch (error) {
      tab.lastError = errorMessage(error);
      throw error;
    } finally {
      tab.isLoading = false;
      this.markChanged(tab.record.workspaceId);
    }
  }

  private async refreshTitle(tab: TabState, live: LiveTab): Promise<void> {
    try {
      const title = await live.page.title();
      if (tab.live !== live || tab.title === title) return;
      tab.title = title;
      this.markChanged(tab.record.workspaceId);
    } catch {
      // A page that navigated away mid-read answers on its next load event.
    }
  }

  private async refreshFavicon(tab: TabState, live: LiveTab): Promise<void> {
    try {
      const result = await live.page.evaluate(FAVICON_SCRIPT);
      const faviconUrl = typeof result === "string" && result.length > 0 ? result : null;
      if (tab.live !== live || tab.faviconUrl === faviconUrl) return;
      tab.faviconUrl = faviconUrl;
      this.markChanged(tab.record.workspaceId);
    } catch {
      // Same as the title: the next load event reads it again.
    }
  }

  private async refreshHistory(tab: TabState, live: LiveTab): Promise<void> {
    try {
      const history = (await live.cdp.send("Page.getNavigationHistory")) as {
        currentIndex?: number;
        entries?: unknown[];
      };
      if (tab.live !== live) return;
      const currentIndex = history.currentIndex ?? 0;
      const count = history.entries?.length ?? 0;
      const canGoBack = currentIndex > 0;
      const canGoForward = currentIndex < count - 1;
      if (canGoBack === tab.canGoBack && canGoForward === tab.canGoForward) return;
      tab.canGoBack = canGoBack;
      tab.canGoForward = canGoForward;
      this.markChanged(tab.record.workspaceId);
    } catch {
      // The history is read again on the next navigation.
    }
  }

  private resolveMetrics(tab: TabState): { width: number; height: number; dpr: number } {
    const viewerDpr = tab.viewerSize?.deviceScaleFactor ?? 1;
    const dpr = Math.min(Math.max(viewerDpr, 1), MAX_DEVICE_SCALE_FACTOR);
    const size =
      tab.record.viewport.mode === "fixed"
        ? tab.record.viewport
        : (tab.viewerSize ?? DEFAULT_PAGE_SIZE);
    return { width: clampDimension(size.width), height: clampDimension(size.height), dpr };
  }

  private async applyMetrics(tab: TabState, live: LiveTab): Promise<void> {
    if (live.page.setViewport) {
      // The window lays the page out (its pane in responsive mode, the preset when fixed) and
      // reports the size through `resized`; a remote viewer's pane never resizes it.
      await live.page.setViewport(tab.record.viewport);
      return;
    }
    const metrics = this.resolveMetrics(tab);
    await live.cdpQueue.run(() =>
      live.cdp.send("Emulation.setDeviceMetricsOverride", {
        width: metrics.width,
        height: metrics.height,
        deviceScaleFactor: metrics.dpr,
        mobile: false,
      }),
    );
    if (tab.live !== live) return;
    tab.pageSize = { width: metrics.width, height: metrics.height };
    tab.deviceScaleFactor = metrics.dpr;
  }

  private async captureDialogs<T>(
    tab: TabState,
    task: () => Promise<T>,
  ): Promise<{ result: T; dialogs: BrowserAutomationDialogEvent[] }> {
    const collector: BrowserAutomationDialogEvent[] = [];
    tab.dialogCollectors.push(collector);
    try {
      const result = await task();
      return { result, dialogs: collector };
    } finally {
      const index = tab.dialogCollectors.indexOf(collector);
      if (index >= 0) tab.dialogCollectors.splice(index, 1);
    }
  }

  private reconcileScreencast(tab: TabState): Promise<void> {
    const run = tab.screencast.reconcile.then(() => this.applyScreencast(tab));
    tab.screencast.reconcile = run.catch((error) => {
      this.logger.warn(
        { error: sanitizedErrorMessage(error), browserId: tab.record.browserId },
        "daemon_browser_screencast_failed",
      );
    });
    return run;
  }

  private async applyScreencast(tab: TabState): Promise<void> {
    const live = tab.live;
    const state = tab.screencast;
    if (!live) return;
    if (state.viewers.size === 0) {
      if (state.running) {
        state.running = null;
        await live.cdp.send("Page.stopScreencast").catch(() => undefined);
      }
      return;
    }
    let desired: DaemonBrowserScreencastRequest = { maxWidth: 0, maxHeight: 0, quality: 0 };
    for (const viewer of state.viewers.values()) {
      desired = {
        maxWidth: Math.max(desired.maxWidth, viewer.maxWidth),
        maxHeight: Math.max(desired.maxHeight, viewer.maxHeight),
        quality: Math.max(desired.quality, viewer.quality),
      };
    }
    const running = state.running;
    if (
      running &&
      running.maxWidth >= desired.maxWidth &&
      running.maxHeight >= desired.maxHeight &&
      running.quality === desired.quality
    ) {
      return;
    }
    if (running) {
      state.running = null;
      await live.cdp.send("Page.stopScreencast").catch(() => undefined);
    }
    await live.page.bringToFront().catch(() => undefined);
    await live.cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: desired.quality,
      maxWidth: desired.maxWidth,
      maxHeight: desired.maxHeight,
      everyNthFrame: 1,
    });
    if (tab.live === live) state.running = desired;
  }

  private handleScreencastFrame(
    tab: TabState,
    live: LiveTab,
    params: Record<string, unknown>,
  ): void {
    if (typeof params.sessionId === "number") {
      void live.cdp
        .send("Page.screencastFrameAck", { sessionId: params.sessionId })
        .catch(() => undefined);
    }
    if (tab.live !== live || !tab.screencast.running || typeof params.data !== "string") return;
    const image = new Uint8Array(Buffer.from(params.data, "base64"));
    const metadata = isRecord(params.metadata) ? params.metadata : {};
    const deviceWidth = numberOr(metadata.deviceWidth, tab.pageSize?.width ?? 0);
    const deviceHeight = numberOr(metadata.deviceHeight, tab.pageSize?.height ?? 0);
    const size = readJpegSize(image) ?? {
      width: Math.round(deviceWidth * tab.deviceScaleFactor),
      height: Math.round(deviceHeight * tab.deviceScaleFactor),
    };
    const frame: DaemonBrowserScreencastFrame = {
      image,
      width: size.width,
      height: size.height,
      deviceWidth,
      deviceHeight,
      deviceScaleFactor: tab.deviceScaleFactor,
      ...(typeof metadata.pageScaleFactor === "number"
        ? { pageScaleFactor: metadata.pageScaleFactor }
        : {}),
      ...(typeof metadata.scrollOffsetX === "number"
        ? { scrollOffsetX: metadata.scrollOffsetX }
        : {}),
      ...(typeof metadata.scrollOffsetY === "number"
        ? { scrollOffsetY: metadata.scrollOffsetY }
        : {}),
      timestamp: this.now(),
    };
    tab.screencast.lastFrame = frame;
    for (const viewer of tab.screencast.viewers.values()) {
      try {
        viewer.onFrame(frame);
      } catch (error) {
        this.logger.warn(
          { error: sanitizedErrorMessage(error), browserId: tab.record.browserId },
          "daemon_browser_frame_listener_failed",
        );
      }
    }
  }

  private endScreencast(tab: TabState, reason: string): void {
    const viewers = [...tab.screencast.viewers.values()];
    tab.screencast.viewers.clear();
    tab.screencast.running = null;
    tab.screencast.lastFrame = null;
    for (const viewer of viewers) {
      try {
        viewer.onEnded(reason);
      } catch (error) {
        this.logger.warn(
          { error: sanitizedErrorMessage(error), browserId: tab.record.browserId },
          "daemon_browser_frame_listener_failed",
        );
      }
    }
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clampDimension(value: number): number {
  return Math.min(Math.max(Math.round(value), 1), MAX_PAGE_DIMENSION);
}
