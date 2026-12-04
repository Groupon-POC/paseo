// Added for Groupon Desk (fork of Paseo, Apache-2.0): this window hosts the pages of its own Mac's daemon browser tabs as webviews: it opens, drives and closes them on the daemon's command and reports what they do, so the person here sees the page itself and every other window the daemon's stream of it.
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import type {
  BrowserPageCommand,
  BrowserPageCommandRequest,
  BrowserPageEvent,
  BrowserTabViewport,
} from "@getpaseo/protocol/messages";
import { getDesktopHost, type DesktopBrowserBridge, type DesktopHostBridge } from "@/desktop/host";
import {
  ensureResidentBrowserWebview,
  rememberBrowserWebviewSize,
  removeResidentBrowserWebview,
  waitForBrowserWebContentsId,
} from "@/desktop/browser/resident-webviews";
import { browserHostKind } from "@/groupon/browser-host-kind";

/** The webview tag's surface this module uses. */
export interface HostedWebviewElement extends HTMLElement {
  loadURL?: (url: string) => Promise<void>;
  getURL?: () => string;
  getTitle?: () => string;
  goBack?: () => void;
  goForward?: () => void;
  reload?: () => void;
  stop?: () => void;
  isLoading?: () => boolean;
  executeJavaScript?: (code: string) => Promise<unknown>;
}

export interface HostedBrowserPage {
  pageId: string;
  browserId: string;
  workspaceId: string;
  webview: HostedWebviewElement;
  viewport: BrowserTabViewport;
}

interface HostedPageState extends HostedBrowserPage {
  dispose: () => void;
}

/** A webview may take this long to attach and register with the main process on a busy Mac. */
export const PAGE_ATTACH_TIMEOUT_MS = 20_000;
/** Back, forward and reload wait this long for the page to settle before answering anyway. */
const NAVIGATION_SETTLE_TIMEOUT_MS = 30_000;
/** A navigation that has not started this long after the call is taken as not happening. */
const NAVIGATION_START_GRACE_MS = 400;
/** How often an opening page looks again whether its webview's first document has loaded. */
const FIRST_DOCUMENT_POLL_MS = 25;

const pagesByBrowserId = new Map<string, HostedPageState>();
const pagesById = new Map<string, HostedPageState>();
const changeListeners = new Set<() => void>();

type CdpBridge = Required<
  Pick<DesktopBrowserBridge, "registerAttachedBrowser" | "cdpAttach" | "cdpSend" | "cdpDetach">
>;

function cdpBridgeOf(host: DesktopHostBridge | null): CdpBridge | null {
  const browser = host?.browser;
  if (
    !browser ||
    typeof browser.registerAttachedBrowser !== "function" ||
    typeof browser.cdpAttach !== "function" ||
    typeof browser.cdpSend !== "function" ||
    typeof browser.cdpDetach !== "function"
  ) {
    return null;
  }
  return {
    registerAttachedBrowser: browser.registerAttachedBrowser,
    cdpAttach: browser.cdpAttach,
    cdpSend: browser.cdpSend,
    cdpDetach: browser.cdpDetach,
  };
}

/** Whether this runtime can host pages for the daemon: an Electron window with the protocol bridge. */
export function canHostBrowserPages(host: DesktopHostBridge | null = getDesktopHost()): boolean {
  return cdpBridgeOf(host) !== null;
}

export function getHostedBrowserPage(browserId: string): HostedBrowserPage | null {
  return pagesByBrowserId.get(browserId) ?? null;
}

export function subscribeHostedBrowserPages(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

function notifyChange(): void {
  for (const listener of changeListeners) listener();
}

/** The webview's own user agent, with the app's marks taken out so sign-in pages see a browser. */
export function hostedPageUserAgent(userAgent: string = navigator.userAgent): string {
  return userAgent
    .replace(/\sGrouponDeskWork\/[^\s]+/g, "")
    .replace(/\sElectron\/[^\s]+/g, "")
    .replace(/\sPaseo\/[^\s]+/g, "")
    .trim();
}

function devicePixelRatio(): number {
  return typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
}

function readEventString(event: Event, key: string): string | null {
  const value = (event as unknown as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

function readEventNumber(event: Event, key: string): number | null {
  const value = (event as unknown as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function consoleLevelName(level: number | null): string {
  switch (level) {
    case 0:
      return "verbose";
    case 1:
      return "info";
    case 2:
      return "warning";
    case 3:
      return "error";
    default:
      return "log";
  }
}

function sizeOf(webview: HTMLElement, viewport: BrowserTabViewport) {
  if (viewport.mode === "fixed") return { width: viewport.width, height: viewport.height };
  const rect = webview.getBoundingClientRect();
  return {
    width: Math.max(1, Math.round(rect.width || webview.clientWidth)),
    height: Math.max(1, Math.round(rect.height || webview.clientHeight)),
  };
}

interface Awaited<T> {
  promise: Promise<T>;
  dispose: () => void;
}

/** The next event of that name, once. */
function eventOnce<T>(webview: HTMLElement, type: string, value: T): Awaited<T> {
  let listener: (() => void) | null = null;
  const promise = new Promise<T>((resolve) => {
    listener = () => resolve(value);
    webview.addEventListener(type, listener);
  });
  return {
    promise,
    dispose: () => {
      if (listener) webview.removeEventListener(type, listener);
    },
  };
}

/** A value after a delay, unless disposed first. */
function after<T>(ms: number, value: T): Awaited<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const promise = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(value), ms);
  });
  return {
    promise,
    dispose: () => {
      if (timer) clearTimeout(timer);
    },
  };
}

/** Whether the webview holds its first document: a URL, and no load in progress. */
function hasFirstDocument(webview: HostedWebviewElement): boolean {
  try {
    return (webview.getURL?.() ?? "") !== "" && webview.isLoading?.() !== true;
  } catch {
    // Electron throws until the element knows its guest.
    return false;
  }
}

/**
 * Resolves once the webview holds its first document (its `src`), or fails after the timeout.
 * Electron's main process starts that load only at the guest's `did-attach`, which can come after
 * the element learned its guest's id; a `goto` sent before it is overtaken by the `src` load, and
 * the tab stays on about:blank. A webview without `getURL` counts as loaded.
 */
async function waitForFirstDocument(
  webview: HostedWebviewElement,
  timeoutMs: number,
): Promise<void> {
  if (typeof webview.getURL !== "function") return;
  const deadline = Date.now() + timeoutMs;
  while (!hasFirstDocument(webview)) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new Error(
        `The browser tab's webview did not load its first page within ${timeoutMs} ms`,
      );
    }
    const waits = [
      eventOnce(webview, "did-attach", undefined),
      eventOnce(webview, "did-stop-loading", undefined),
      after(Math.min(FIRST_DOCUMENT_POLL_MS, remainingMs), undefined),
    ];
    try {
      await Promise.race(waits.map((wait) => wait.promise));
    } finally {
      for (const wait of waits) wait.dispose();
    }
  }
}

/** Back, forward and reload: the page is settled when it stops loading, or never started to. */
async function awaitNavigationSettled(webview: HTMLElement): Promise<void> {
  const stopped = eventOnce(webview, "did-stop-loading", "stopped" as const);
  const started = eventOnce(webview, "did-start-loading", "started" as const);
  const grace = after(NAVIGATION_START_GRACE_MS, "idle" as const);
  const settle = after(NAVIGATION_SETTLE_TIMEOUT_MS, "timeout" as const);
  try {
    const first = await Promise.race([stopped.promise, started.promise, grace.promise]);
    if (first !== "started") return;
    await Promise.race([stopped.promise, settle.promise]);
  } finally {
    for (const wait of [stopped, started, grace, settle]) wait.dispose();
  }
}

export interface BrowserPageHostOptions {
  serverId: string;
  getHost?: () => DesktopHostBridge | null;
  attachTimeoutMs?: number;
  /** Tests replace the webview tag with a plain element. */
  createWebview?: (input: {
    browserId: string;
    workspaceId: string;
  }) => HostedWebviewElement | null;
}

interface PageHostContext {
  client: Pick<DaemonClient, "sendBrowserPageCommandResponse" | "sendBrowserPageEvent">;
  bridge: CdpBridge;
  attachTimeoutMs: number;
  createWebview: (input: { browserId: string; workspaceId: string }) => HostedWebviewElement | null;
}

async function openPage(
  context: PageHostContext,
  pageId: string,
  command: Extract<BrowserPageCommand, { kind: "open" }>,
): Promise<void> {
  const existing = pagesByBrowserId.get(command.browserId);
  if (existing) existing.dispose();
  const webview = context.createWebview({
    browserId: command.browserId,
    workspaceId: command.workspaceId,
  });
  if (!webview) throw new Error("This window cannot create a browser webview");
  if (command.viewport.mode === "fixed") {
    rememberBrowserWebviewSize({
      browserId: command.browserId,
      width: command.viewport.width,
      height: command.viewport.height,
    });
  }
  const emit = (event: BrowserPageEvent) => {
    if (pagesById.get(pageId) !== state) return;
    context.client.sendBrowserPageEvent(pageId, event);
  };
  const onNavigate = (event: Event) => {
    const url = readEventString(event, "url") ?? webview.getURL?.() ?? "";
    if (url) emit({ kind: "navigated", url });
  };
  const onDomReady = () => emit({ kind: "domcontentloaded" });
  const onStopLoading = () => emit({ kind: "load" });
  const onCrash = () => emit({ kind: "crash" });
  const onDestroyed = () => {
    emit({ kind: "close" });
    state.dispose();
  };
  const onConsole = (event: Event) => {
    const text = readEventString(event, "message") ?? "";
    const sourceId = readEventString(event, "sourceId");
    const line = readEventNumber(event, "line");
    emit({
      kind: "console",
      level: consoleLevelName(readEventNumber(event, "level")),
      text,
      ...(sourceId ? { url: sourceId } : {}),
      ...(line !== null && line >= 0 ? { line } : {}),
    });
  };
  let lastSize: { width: number; height: number; deviceScaleFactor: number } | null = null;
  const reportSize = () => {
    const size = { ...sizeOf(webview, state.viewport), deviceScaleFactor: devicePixelRatio() };
    if (
      lastSize &&
      lastSize.width === size.width &&
      lastSize.height === size.height &&
      lastSize.deviceScaleFactor === size.deviceScaleFactor
    ) {
      return;
    }
    lastSize = size;
    emit({ kind: "resized", ...size });
  };
  const sizeObserver =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => reportSize());
  const state: HostedPageState = {
    pageId,
    browserId: command.browserId,
    workspaceId: command.workspaceId,
    webview,
    viewport: command.viewport,
    dispose: () => {
      if (pagesById.get(pageId) !== state) return;
      pagesById.delete(pageId);
      pagesByBrowserId.delete(command.browserId);
      sizeObserver?.disconnect();
      webview.removeEventListener("did-navigate", onNavigate);
      webview.removeEventListener("did-navigate-in-page", onNavigate);
      webview.removeEventListener("dom-ready", onDomReady);
      webview.removeEventListener("did-stop-loading", onStopLoading);
      webview.removeEventListener("render-process-gone", onCrash);
      webview.removeEventListener("destroyed", onDestroyed);
      webview.removeEventListener("console-message", onConsole);
      void context.bridge.cdpDetach(command.browserId).catch(() => undefined);
      removeResidentBrowserWebview(command.browserId);
      notifyChange();
    },
  };
  pagesById.set(pageId, state);
  pagesByBrowserId.set(command.browserId, state);
  webview.addEventListener("did-navigate", onNavigate);
  webview.addEventListener("did-navigate-in-page", onNavigate);
  webview.addEventListener("dom-ready", onDomReady);
  webview.addEventListener("did-stop-loading", onStopLoading);
  webview.addEventListener("render-process-gone", onCrash);
  webview.addEventListener("destroyed", onDestroyed);
  webview.addEventListener("console-message", onConsole);
  notifyChange();
  try {
    const webContentsId = await waitForBrowserWebContentsId(webview, context.attachTimeoutMs);
    // The main process finds the guest by its registration alone. The webview's own `did-attach`
    // registration may still be on its way, so the page host registers the guest itself and waits
    // for the answer: opening the protocol first fails with "not registered in this window".
    await context.bridge.registerAttachedBrowser({
      browserId: command.browserId,
      workspaceId: command.workspaceId,
      webContentsId,
    });
    await context.bridge.cdpAttach(command.browserId);
    // The daemon navigates the page to the tab's URL once `open` answers; answering before the
    // `src` load would let that load overtake the navigation.
    await waitForFirstDocument(webview, context.attachTimeoutMs);
  } catch (error) {
    state.dispose();
    throw error;
  }
  sizeObserver?.observe(webview);
  reportSize();
}

async function runCommand(
  context: PageHostContext,
  request: BrowserPageCommandRequest,
): Promise<unknown> {
  const { pageId, command } = request;
  if (command.kind === "open") {
    await openPage(context, pageId, command);
    return undefined;
  }
  const page = pagesById.get(pageId);
  if (!page) {
    if (command.kind === "close") return undefined;
    throw new Error("The browser tab's page is not open in this window");
  }
  const { webview } = page;
  switch (command.kind) {
    case "close":
      page.dispose();
      return undefined;
    case "goto":
      if (!webview.loadURL) throw new Error("This webview cannot load a URL");
      await webview.loadURL(command.url);
      return undefined;
    case "back":
    case "forward":
    case "reload":
      await moveInHistory(webview, command.kind);
      return undefined;
    case "title":
      return webview.getTitle?.() ?? "";
    case "evaluate":
      if (!webview.executeJavaScript) throw new Error("This webview cannot run JavaScript");
      return webview.executeJavaScript(command.code);
    case "cdp":
      return context.bridge.cdpSend(page.browserId, command.method, command.params);
    case "set_viewport":
      page.viewport = command.viewport;
      if (command.viewport.mode === "fixed") {
        rememberBrowserWebviewSize({
          browserId: page.browserId,
          width: command.viewport.width,
          height: command.viewport.height,
        });
      }
      notifyChange();
      context.client.sendBrowserPageEvent(pageId, {
        kind: "resized",
        ...sizeOf(webview, command.viewport),
        deviceScaleFactor: devicePixelRatio(),
      });
      return undefined;
  }
}

/** Back, forward or reload, answered once the page settled (or never started to move). */
async function moveInHistory(
  webview: HostedWebviewElement,
  action: "back" | "forward" | "reload",
): Promise<void> {
  const settled = awaitNavigationSettled(webview);
  if (action === "back") webview.goBack?.();
  else if (action === "forward") webview.goForward?.();
  else webview.reload?.();
  await settled;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Answers one of the daemon's page commands; exported for the tests. */
export async function handleBrowserPageCommand(
  context: PageHostContext,
  request: BrowserPageCommandRequest,
): Promise<void> {
  try {
    const result = await runCommand(context, request);
    context.client.sendBrowserPageCommandResponse({
      requestId: request.requestId,
      pageId: request.pageId,
      ...(result !== undefined ? { result } : {}),
    });
  } catch (error) {
    context.client.sendBrowserPageCommandResponse({
      requestId: request.requestId,
      pageId: request.pageId,
      error: errorMessage(error),
    });
  }
}

function defaultCreateWebview(input: {
  browserId: string;
  workspaceId: string;
}): HostedWebviewElement | null {
  return ensureResidentBrowserWebview({
    browserId: input.browserId,
    workspaceId: input.workspaceId,
    url: "about:blank",
  }) as HostedWebviewElement | null;
}

/** Closes every page this window hosts: the daemon hears `close` for each through its registration ending. */
export function disposeHostedBrowserPages(): void {
  for (const page of Array.from(pagesById.values())) page.dispose();
}

/**
 * Registers this window as the page host of the daemon it is connected to, and serves the daemon's
 * page commands until unmounted. Mounted only for the daemon on this Mac, by the owner's window.
 */
export function mountBrowserPageHost(
  client: DaemonClient,
  options: BrowserPageHostOptions,
): () => void {
  const getHost = options.getHost ?? getDesktopHost;
  const bridge = cdpBridgeOf(getHost());
  if (!bridge) return () => {};
  const context: PageHostContext = {
    client,
    bridge,
    attachTimeoutMs: options.attachTimeoutMs ?? PAGE_ATTACH_TIMEOUT_MS,
    createWebview: options.createWebview ?? defaultCreateWebview,
  };
  const registration = client.registerBrowserPageHost({
    hostKind: browserHostKind(),
    userAgent: hostedPageUserAgent(),
  });
  const unsubscribe = registration.subscribe({
    snapshot: () => {},
    update: (message) => {
      if (message.type !== "browser.page.command.request") return;
      void handleBrowserPageCommand(context, message);
    },
    error: (error) => console.warn("[browser-page-host] registration failed", error),
  });
  const cdpEvents = getHost()?.events?.on?.("browser-cdp", (payload) => {
    if (!payload || typeof payload !== "object") return;
    const { browserId, method, params } = payload as Partial<
      import("@/desktop/host").DesktopBrowserCdpEvent
    >;
    if (typeof browserId !== "string" || typeof method !== "string") return;
    const page = pagesByBrowserId.get(browserId);
    if (!page) return;
    client.sendBrowserPageEvent(page.pageId, {
      kind: "cdp",
      method,
      params: params && typeof params === "object" ? params : {},
    });
  });
  return () => {
    unsubscribe();
    if (typeof cdpEvents === "function") cdpEvents();
    else void cdpEvents?.then((dispose) => dispose());
    disposeHostedBrowserPages();
    void registration
      .release()
      .catch((error) => console.warn("[browser-page-host] release failed", error));
  };
}

/** Tests only. */
export function clearHostedBrowserPagesForTests(): void {
  pagesById.clear();
  pagesByBrowserId.clear();
  changeListeners.clear();
}
