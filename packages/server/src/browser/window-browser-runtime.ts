// Added for Groupon Desk (fork of Paseo, Apache-2.0): the daemon's browser runtime on a Mac: the work window on this Mac hosts every tab's page as its own webview, and the daemon drives it over the window's connection.
import { randomUUID } from "node:crypto";
import type { Logger } from "pino";
import type {
  BrowserPageCommand,
  BrowserPageCommandRequest,
  BrowserPageCommandResponse,
  BrowserPageEvent,
  BrowserTabViewport,
} from "@getpaseo/protocol/messages";

import { dialogAcceptValue } from "./automation/dialog-handling.js";
import type {
  DaemonBrowserCapabilityState,
  DaemonBrowserDialog,
  DaemonBrowserInstance,
  DaemonBrowserLaunch,
  DaemonBrowserPage,
  DaemonBrowserPageEvents,
  DaemonBrowserPageOpening,
  DaemonBrowserRuntime,
  DaemonCdpSession,
} from "./browser-runtime.js";
import { sanitizedErrorMessage } from "./browser-url.js";

export const BROWSER_PAGE_HOST_MISSING_MESSAGE =
  "Open Groupon Desk's work window on this Mac: it shows the browser tabs.";

/** A command's answer waits this long; a navigation, this long too (Chromium's own load timeout is shorter). */
export const BROWSER_PAGE_COMMAND_TIMEOUT_MS = 60_000;

/** One window connected to this daemon that offers to host pages. */
export interface BrowserPageHostLink {
  clientId: string;
  hostKind: string;
  userAgent: string | null;
  send(message: BrowserPageCommandRequest): void;
}

interface RegisteredHost extends BrowserPageHostLink {
  registeredAt: number;
  gone: Set<() => void>;
}

interface PendingCommand {
  hostClientId: string;
  resolve(result: unknown): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

type PageListeners = { [K in keyof DaemonBrowserPageEvents]: Set<DaemonBrowserPageEvents[K]> };
type CdpListener = (params: Record<string, unknown>) => void;

export interface WindowBrowserRuntimeOptions {
  logger: Logger;
  now?: () => number;
  commandTimeoutMs?: number;
}

/** A development window names itself so the installed app's window is preferred (the broker's rule). */
function isDevelopmentHostKind(hostKind: string): boolean {
  return hostKind.includes("(development)");
}

/**
 * The runtime the daemon's tab manager uses on a Mac. `launch()` binds the manager to the window
 * hosting pages right now; when that window leaves, the instance reports itself disconnected and
 * the manager opens every tab again on the next host. With no window the capability says what to
 * do, and a launch fails with the same sentence.
 */
export class WindowBrowserRuntime implements DaemonBrowserRuntime {
  private readonly logger: Logger;
  private readonly now: () => number;
  private readonly commandTimeoutMs: number;
  private readonly hosts = new Map<string, RegisteredHost>();
  private readonly pages = new Map<string, WindowPage>();
  private readonly pending = new Map<string, PendingCommand>();
  private readonly changeListeners = new Set<() => void>();

  public constructor(options: WindowBrowserRuntimeOptions) {
    this.logger = options.logger;
    this.now = options.now ?? (() => Date.now());
    this.commandTimeoutMs = options.commandTimeoutMs ?? BROWSER_PAGE_COMMAND_TIMEOUT_MS;
  }

  /** Fires when the set of hosts changes, so the daemon republishes its browser capability. */
  public onChange(listener: () => void): () => void {
    this.changeListeners.add(listener);
    return () => {
      this.changeListeners.delete(listener);
    };
  }

  public hasHost(): boolean {
    return this.hosts.size > 0;
  }

  /** The window pages open in: the installed app's before a development one, the newest among equals. */
  public currentHost(): BrowserPageHostLink | null {
    let best: RegisteredHost | null = null;
    for (const host of this.hosts.values()) {
      if (!best) {
        best = host;
        continue;
      }
      const bestDev = isDevelopmentHostKind(best.hostKind);
      const hostDev = isDevelopmentHostKind(host.hostKind);
      if (bestDev !== hostDev) {
        if (!hostDev) best = host;
        continue;
      }
      if (host.registeredAt > best.registeredAt) best = host;
    }
    return best;
  }

  /** A window offers to host pages; the returned function withdraws it (its pages are gone with it). */
  public registerHost(link: BrowserPageHostLink): () => void {
    const host: RegisteredHost = { ...link, registeredAt: this.now(), gone: new Set() };
    const previous = this.hosts.get(link.clientId);
    if (previous) this.releaseHost(previous);
    this.hosts.set(link.clientId, host);
    this.logger.info(
      { clientId: link.clientId, hostKind: link.hostKind },
      "browser_page_host_registered",
    );
    this.notifyChange();
    return () => {
      if (this.hosts.get(link.clientId) !== host) return;
      this.hosts.delete(link.clientId);
      this.releaseHost(host);
      this.logger.info({ clientId: link.clientId }, "browser_page_host_left");
      this.notifyChange();
    };
  }

  /** A window answered a command; only the window the command went to is heard. */
  public receiveResponse(message: BrowserPageCommandResponse, fromClientId: string): void {
    const pending = this.pending.get(message.payload.requestId);
    if (!pending || pending.hostClientId !== fromClientId) return;
    this.pending.delete(message.payload.requestId);
    clearTimeout(pending.timer);
    if (message.payload.error !== undefined) pending.reject(new Error(message.payload.error));
    else pending.resolve(message.payload.result);
  }

  public receiveEvent(pageId: string, event: BrowserPageEvent, fromClientId: string): void {
    const page = this.pages.get(pageId);
    if (!page || page.hostClientId !== fromClientId) return;
    page.receive(event);
  }

  public capabilityState(): DaemonBrowserCapabilityState {
    return this.hasHost()
      ? { enabled: true, reason: "" }
      : { enabled: false, reason: BROWSER_PAGE_HOST_MISSING_MESSAGE };
  }

  public async launch(): Promise<DaemonBrowserLaunch> {
    const host = this.currentHost();
    if (!host) throw new Error(BROWSER_PAGE_HOST_MISSING_MESSAGE);
    const registered = this.hosts.get(host.clientId);
    if (!registered) throw new Error(BROWSER_PAGE_HOST_MISSING_MESSAGE);
    const instance: DaemonBrowserInstance = {
      userAgent: registered.userAgent,
      goneMessage: "The work window closed; the tab opens again once a window on this Mac is back.",
      newPage: async (opening) => {
        if (this.hosts.get(registered.clientId) !== registered) {
          throw new Error(BROWSER_PAGE_HOST_MISSING_MESSAGE);
        }
        const page = new WindowPage(this, registered);
        await page.open(opening);
        return page;
      },
      onDisconnected: (listener) => {
        if (this.hosts.get(registered.clientId) !== registered) {
          listener();
          return;
        }
        registered.gone.add(listener);
      },
      close: async () => {
        for (const page of Array.from(this.pages.values())) {
          if (page.host === registered) await page.close().catch(() => undefined);
        }
      },
    };
    return {
      instance,
      executable: `${registered.hostKind} (${registered.clientId})`,
      headless: false,
      profilePath: "the work window's browser profile",
    };
  }

  /** The runtime's own: a page registers while it is open, so events find it. */
  public trackPage(page: WindowPage): void {
    this.pages.set(page.pageId, page);
  }

  public forgetPage(page: WindowPage): void {
    if (this.pages.get(page.pageId) === page) this.pages.delete(page.pageId);
  }

  public sendCommand(
    host: RegisteredHost,
    pageId: string,
    command: BrowserPageCommand,
  ): Promise<unknown> {
    if (this.hosts.get(host.clientId) !== host) {
      return Promise.reject(new Error(BROWSER_PAGE_HOST_MISSING_MESSAGE));
    }
    const requestId = randomUUID();
    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(requestId)) {
          reject(
            new Error(
              `The work window did not answer ${command.kind} within ${this.commandTimeoutMs} ms`,
            ),
          );
        }
      }, this.commandTimeoutMs);
      this.pending.set(requestId, { hostClientId: host.clientId, resolve, reject, timer });
      try {
        host.send({ type: "browser.page.command.request", requestId, pageId, command });
      } catch (error) {
        this.pending.delete(requestId);
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  private releaseHost(host: RegisteredHost): void {
    for (const [requestId, pending] of Array.from(this.pending.entries())) {
      if (pending.hostClientId === host.clientId) {
        this.pending.delete(requestId);
        clearTimeout(pending.timer);
        pending.reject(new Error(BROWSER_PAGE_HOST_MISSING_MESSAGE));
      }
    }
    // The instance is gone before its pages close, so the manager's word is the window's leaving,
    // not a page closing on its own.
    for (const listener of host.gone) {
      try {
        listener();
      } catch (error) {
        this.logger.warn(
          { error: sanitizedErrorMessage(error) },
          "browser_page_host_gone_listener_failed",
        );
      }
    }
    host.gone.clear();
    for (const page of Array.from(this.pages.values())) {
      if (page.host === host) page.hostGone();
    }
  }

  private notifyChange(): void {
    for (const listener of this.changeListeners) {
      try {
        listener();
      } catch (error) {
        this.logger.warn(
          { error: sanitizedErrorMessage(error) },
          "browser_page_host_change_listener_failed",
        );
      }
    }
  }
}

/** One page the window hosts, as the manager sees a page. */
class WindowPage implements DaemonBrowserPage {
  public readonly pageId = randomUUID();
  public readonly hostClientId: string;
  private currentUrl = "about:blank";
  private closed = false;
  private opened = false;
  private readonly cdpListeners = new Map<string, Set<CdpListener>>();
  private readonly listeners: PageListeners = {
    load: new Set(),
    domcontentloaded: new Set(),
    close: new Set(),
    crash: new Set(),
    navigated: new Set(),
    console: new Set(),
    dialog: new Set(),
    popup: new Set(),
    resized: new Set(),
  };

  public constructor(
    private readonly runtime: WindowBrowserRuntime,
    public readonly host: RegisteredHost,
  ) {
    this.hostClientId = host.clientId;
    runtime.trackPage(this);
  }

  /** The page exists in the window once `open` ran; the manager calls `goto` for the tab's URL. */
  public async open(opening: DaemonBrowserPageOpening): Promise<void> {
    try {
      await this.send({ kind: "open", ...opening });
    } catch (error) {
      this.closed = true;
      this.runtime.forgetPage(this);
      throw error;
    }
    this.opened = true;
  }

  public url(): string {
    return this.currentUrl;
  }

  public async title(): Promise<string> {
    const result = await this.send({ kind: "title" });
    return typeof result === "string" ? result : "";
  }

  public async goto(url: string): Promise<void> {
    await this.send({ kind: "goto", url });
  }

  public async goBack(): Promise<void> {
    await this.send({ kind: "back" });
  }

  public async goForward(): Promise<void> {
    await this.send({ kind: "forward" });
  }

  public async reload(): Promise<void> {
    await this.send({ kind: "reload" });
  }

  public evaluate(code: string): Promise<unknown> {
    return this.send({ kind: "evaluate", code });
  }

  public async screenshotPng(): Promise<Uint8Array> {
    const result = (await this.send({
      kind: "cdp",
      method: "Page.captureScreenshot",
      params: { format: "png" },
    })) as { data?: unknown };
    if (typeof result?.data !== "string") throw new Error("The page returned no screenshot");
    return new Uint8Array(Buffer.from(result.data, "base64"));
  }

  public async bringToFront(): Promise<void> {
    // The window shows the page where the person put it; nothing is brought anywhere.
  }

  public setViewport(viewport: BrowserTabViewport): Promise<void> {
    return this.send({ kind: "set_viewport", viewport }).then(() => undefined);
  }

  public async createCdpSession(): Promise<DaemonCdpSession> {
    return {
      send: (method, params) => this.send({ kind: "cdp", method, ...(params ? { params } : {}) }),
      on: (event, listener) => {
        let listeners = this.cdpListeners.get(event);
        if (!listeners) {
          listeners = new Set();
          this.cdpListeners.set(event, listeners);
        }
        listeners.add(listener);
      },
      off: (event, listener) => {
        this.cdpListeners.get(event)?.delete(listener);
      },
      detach: async () => {
        this.cdpListeners.clear();
      },
    };
  }

  public async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.runtime.forgetPage(this);
    if (this.opened) await this.send({ kind: "close" }, true).catch(() => undefined);
  }

  public isClosed(): boolean {
    return this.closed;
  }

  public on<K extends keyof DaemonBrowserPageEvents>(
    event: K,
    listener: DaemonBrowserPageEvents[K],
  ): void {
    (this.listeners[event] as Set<DaemonBrowserPageEvents[K]>).add(listener);
  }

  /** The window reports what the page did. */
  public receive(event: BrowserPageEvent): void {
    if (this.closed) return;
    switch (event.kind) {
      case "navigated":
        this.currentUrl = event.url;
        for (const listener of this.listeners.navigated) listener(event.url);
        return;
      case "domcontentloaded":
        for (const listener of this.listeners.domcontentloaded) listener();
        return;
      case "load":
        for (const listener of this.listeners.load) listener();
        return;
      case "close":
        this.closed = true;
        this.runtime.forgetPage(this);
        for (const listener of this.listeners.close) listener();
        return;
      case "crash":
        for (const listener of this.listeners.crash) listener();
        return;
      case "console": {
        const message = {
          type: () => event.level,
          text: () => event.text,
          location: () => ({ url: event.url ?? "", lineNumber: event.line ?? 0 }),
        };
        for (const listener of this.listeners.console) listener(message);
        return;
      }
      case "resized":
        for (const listener of this.listeners.resized) listener(event);
        return;
      case "cdp":
        if (event.method === "Page.javascriptDialogOpening") this.receiveDialog(event.params);
        for (const listener of this.cdpListeners.get(event.method) ?? []) listener(event.params);
        return;
    }
  }

  /** The window left: the page is gone with it, and the manager hears `close`. */
  public hostGone(): void {
    if (this.closed) return;
    this.closed = true;
    this.runtime.forgetPage(this);
    for (const listener of this.listeners.close) listener();
  }

  private receiveDialog(params: Record<string, unknown>): void {
    const type = typeof params.type === "string" ? params.type : "alert";
    const message = typeof params.message === "string" ? params.message : "";
    const defaultValue = typeof params.defaultPrompt === "string" ? params.defaultPrompt : "";
    const handle = (accept: boolean) =>
      this.send({ kind: "cdp", method: "Page.handleJavaScriptDialog", params: { accept } }).then(
        () => undefined,
      );
    const dialog: DaemonBrowserDialog = {
      type: () => type,
      message: () => message,
      defaultValue: () => defaultValue,
      accept: () => handle(true),
      dismiss: () => handle(false),
    };
    if (this.listeners.dialog.size === 0) {
      // Nobody is listening: the daemon's own policy decides, as the manager would.
      void handle(dialogAcceptValue(normalizeDialogType(type))).catch(() => undefined);
      return;
    }
    for (const listener of this.listeners.dialog) listener(dialog);
  }

  private send(command: BrowserPageCommand, evenWhenClosed = false): Promise<unknown> {
    if (this.closed && !evenWhenClosed) return Promise.reject(new Error("The page is closed"));
    return this.runtime.sendCommand(this.host, this.pageId, command);
  }
}

function normalizeDialogType(type: string): "alert" | "confirm" | "prompt" | "beforeunload" {
  return type === "confirm" || type === "prompt" || type === "beforeunload" ? type : "alert";
}

export type { WindowPage };
