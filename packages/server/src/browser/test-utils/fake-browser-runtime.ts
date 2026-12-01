// Added for Groupon Desk (fork of Paseo, Apache-2.0): an in-memory browser behind the daemon's runtime interface, so the tab manager, the host and the session controller are proven without Chromium.
import type {
  DaemonBrowserCapabilityState,
  DaemonBrowserConsoleMessage,
  DaemonBrowserDialog,
  DaemonBrowserInstance,
  DaemonBrowserLaunch,
  DaemonBrowserPage,
  DaemonBrowserPageEvents,
  DaemonBrowserRuntime,
  DaemonCdpSession,
} from "../browser-runtime.js";

export interface RecordedCdpCommand {
  method: string;
  params?: Record<string, unknown>;
}

type CdpListener = (params: Record<string, unknown>) => void;

export class FakeCdpSession implements DaemonCdpSession {
  public readonly commands: RecordedCdpCommand[] = [];
  public detached = false;
  public historyIndex = 0;
  public historyLength = 1;
  public failing = new Map<string, Error>();
  /** Every command takes this long to answer, like a round trip to a busy Chromium. */
  public delayMs = 0;
  private readonly listeners = new Map<string, Set<CdpListener>>();

  public async send(method: string, params?: Record<string, unknown>): Promise<unknown> {
    this.commands.push({ method, ...(params ? { params } : {}) });
    const failure = this.failing.get(method);
    if (failure) throw failure;
    if (this.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    if (method === "Page.getNavigationHistory") {
      return {
        currentIndex: this.historyIndex,
        entries: Array.from({ length: this.historyLength }, (_, index) => ({ id: index })),
      };
    }
    return {};
  }

  public on(event: string, listener: CdpListener): void {
    let listeners = this.listeners.get(event);
    if (!listeners) {
      listeners = new Set();
      this.listeners.set(event, listeners);
    }
    listeners.add(listener);
  }

  public off(event: string, listener: CdpListener): void {
    this.listeners.get(event)?.delete(listener);
  }

  public async detach(): Promise<void> {
    this.detached = true;
  }

  public emit(event: string, params: Record<string, unknown>): void {
    for (const listener of this.listeners.get(event) ?? []) listener(params);
  }

  public commandsNamed(method: string): RecordedCdpCommand[] {
    return this.commands.filter((command) => command.method === method);
  }

  public listenerCount(event: string): number {
    return this.listeners.get(event)?.size ?? 0;
  }
}

/** A JPEG header whose start-of-frame names the given size; enough for the frame pipeline. */
export function fakeJpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x03,
    0x01,
    0x22,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
    0xff,
    0xd9,
  ]);
}

export const FAKE_PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

export interface FakeSnapshotNode {
  role: string;
  name: string;
  tagName: string;
  ref?: string;
  attributes?: string[];
  children?: unknown[];
}

type PageListeners = { [K in keyof DaemonBrowserPageEvents]: Set<DaemonBrowserPageEvents[K]> };

export class FakePage implements DaemonBrowserPage {
  public currentUrl = "about:blank";
  public currentTitle = "";
  public closed = false;
  public readonly navigations: string[] = [];
  public readonly actions: string[] = [];
  public readonly scripts: string[] = [];
  public readonly cdp = new FakeCdpSession();
  public failNavigationTo: string | null = null;
  public bodyText = "";
  public snapshotNodes: FakeSnapshotNode[] = [];
  public clickedRefs: string[] = [];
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

  public url(): string {
    return this.currentUrl;
  }

  public async title(): Promise<string> {
    return this.currentTitle;
  }

  public async goto(url: string): Promise<void> {
    this.navigations.push(url);
    if (this.failNavigationTo === url) {
      throw new Error(`net::ERR_NAME_NOT_RESOLVED at ${url}`);
    }
    this.currentUrl = url;
    this.emit("navigated", url);
    await Promise.resolve();
    this.emit("domcontentloaded");
    this.emit("load");
  }

  public async goBack(): Promise<void> {
    this.actions.push("back");
  }

  public async goForward(): Promise<void> {
    this.actions.push("forward");
  }

  public async reload(): Promise<void> {
    this.actions.push("reload");
  }

  public async evaluate(code: string): Promise<unknown> {
    this.scripts.push(code);
    if (code.includes('link[rel~="icon"]')) {
      return this.currentUrl.startsWith("http")
        ? new URL("/favicon.ico", this.currentUrl).href
        : null;
    }
    if (code.includes("document.body.innerText")) {
      return this.bodyText;
    }
    if (code.includes("__PASEO_ARIA_SNAPSHOT__")) {
      return JSON.stringify(snapshotResult(this.snapshotNodes));
    }
    if (code.includes("Timed out waiting") || code.includes("performance.now()")) {
      return {
        ok: true,
        target: { point: { x: 40, y: 30 }, rect: { x: 20, y: 10, width: 40, height: 40 } },
      };
    }
    if (code.includes("window.innerWidth") && code.includes("window.innerHeight")) {
      return { x: 640, y: 400 };
    }
    if (code.includes("element.focus({ preventScroll: true })")) {
      return { editable: false };
    }
    return true;
  }

  public async screenshotPng(): Promise<Uint8Array> {
    this.actions.push("screenshot");
    return FAKE_PNG;
  }

  public async bringToFront(): Promise<void> {
    this.actions.push("bringToFront");
  }

  public async createCdpSession(): Promise<DaemonCdpSession> {
    return this.cdp;
  }

  public async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.emit("close");
  }

  public isClosed(): boolean {
    return this.closed;
  }

  public on<K extends keyof DaemonBrowserPageEvents>(
    event: K,
    listener: DaemonBrowserPageEvents[K],
  ): void {
    this.listeners[event].add(listener);
  }

  public emit<K extends keyof DaemonBrowserPageEvents>(
    event: K,
    ...args: Parameters<DaemonBrowserPageEvents[K]>
  ): void {
    for (const listener of this.listeners[event]) {
      (listener as (...listenerArgs: Parameters<DaemonBrowserPageEvents[K]>) => void)(...args);
    }
  }

  /** The page opened a popup; the fake popup is returned so a test sees whether it was closed. */
  public openPopup(): FakePage {
    const popup = new FakePage();
    this.emit("popup", popup);
    return popup;
  }

  /** The page's own crash, as Chromium reports it. */
  public crash(): void {
    this.emit("crash");
  }

  public logConsole(level: string, text: string, url = "", lineNumber = 0): void {
    const message: DaemonBrowserConsoleMessage = {
      type: () => level,
      text: () => text,
      location: () => ({ url, lineNumber }),
    };
    this.emit("console", message);
  }

  public openDialog(type: string, message: string): { accepted: boolean | null } {
    const outcome: { accepted: boolean | null } = { accepted: null };
    const dialog: DaemonBrowserDialog = {
      type: () => type,
      message: () => message,
      defaultValue: () => "",
      accept: async () => {
        outcome.accepted = true;
      },
      dismiss: async () => {
        outcome.accepted = false;
      },
    };
    this.emit("dialog", dialog);
    return outcome;
  }

  /** A screencast frame from Chromium, as the CDP session delivers it. */
  public emitScreencastFrame(input: {
    width: number;
    height: number;
    deviceWidth?: number;
    deviceHeight?: number;
    sessionId?: number;
  }): void {
    this.cdp.emit("Page.screencastFrame", {
      data: Buffer.from(fakeJpeg(input.width, input.height)).toString("base64"),
      metadata: {
        deviceWidth: input.deviceWidth ?? input.width,
        deviceHeight: input.deviceHeight ?? input.height,
        pageScaleFactor: 1,
        scrollOffsetX: 0,
        scrollOffsetY: 0,
        timestamp: 1,
      },
      sessionId: input.sessionId ?? 7,
    });
  }
}

export class FakeBrowserInstance implements DaemonBrowserInstance {
  public readonly userAgent = "Mozilla/5.0 (Macintosh) Chrome/131.0.0.0 Safari/537.36";
  public readonly pages: FakePage[] = [];
  public closed = false;
  /** Awaited before a page is created, so a test can act while a page is still opening. */
  public beforeNewPage: (() => Promise<void>) | null = null;
  private readonly disconnectedListeners: Array<() => void> = [];

  public async newPage(): Promise<DaemonBrowserPage> {
    await this.beforeNewPage?.();
    const page = new FakePage();
    this.pages.push(page);
    return page;
  }

  public onDisconnected(listener: () => void): void {
    this.disconnectedListeners.push(listener);
  }

  public async close(): Promise<void> {
    this.closed = true;
  }

  /** The browser process went away under the daemon. */
  public disconnect(): void {
    for (const page of this.pages) page.closed = true;
    for (const listener of this.disconnectedListeners.splice(0)) listener();
  }
}

export class FakeBrowserRuntime implements DaemonBrowserRuntime {
  public readonly launches: FakeBrowserInstance[] = [];
  public capability: DaemonBrowserCapabilityState = { enabled: true, reason: "" };
  public launchError: Error | null = null;

  public capabilityState(): DaemonBrowserCapabilityState {
    return this.capability;
  }

  public async launch(): Promise<DaemonBrowserLaunch> {
    if (this.launchError) throw this.launchError;
    const instance = new FakeBrowserInstance();
    this.launches.push(instance);
    return {
      instance,
      executable: "/fake/chrome",
      headless: true,
      profilePath: "/fake/profile",
    };
  }

  public get currentPages(): FakePage[] {
    return this.launches.at(-1)?.pages ?? [];
  }
}

export function snapshotResult(nodes: FakeSnapshotNode[]) {
  const refs = nodes.flatMap((node) =>
    node.ref
      ? [
          {
            ref: node.ref,
            fingerprint: {
              role: node.role,
              name: node.name,
              tagName: node.tagName,
              type: "",
              ariaLabel: "",
            },
          },
        ]
      : [],
  );
  return {
    marker: "__PASEO_ARIA_SNAPSHOT__",
    root: {
      kind: "role",
      role: "document",
      name: "Fixture",
      tagName: "document",
      attributes: [],
      children: nodes.map((node) => ({
        kind: "role",
        role: node.role,
        name: node.name,
        tagName: node.tagName,
        attributes: node.attributes ?? [],
        ...(node.ref
          ? { ref: node.ref, fingerprint: refs.find((ref) => ref.ref === node.ref)?.fingerprint }
          : {}),
        children: node.children ?? [],
      })),
    },
    refs,
    truncated: false,
    stats: {
      nodeCount: nodes.length + 1,
      refCount: refs.length,
      textLength: 0,
      iframeCount: 0,
      maxDepth: 1,
    },
  };
}

export async function flushTimers(ms = 60): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}
