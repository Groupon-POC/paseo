// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests of the window hosting the daemon's browser pages: a page opens as a webview and attaches its protocol, commands drive it, its events and sizes reach the daemon, and it closes.
import { afterEach, describe, expect, test, vi } from "vitest";
import type {
  BrowserPageCommand,
  BrowserPageCommandRequest,
  BrowserPageCommandResponse,
  BrowserPageEvent,
} from "@getpaseo/protocol/messages";
import type { DesktopHostBridge } from "@/desktop/host";
import {
  clearHostedBrowserPagesForTests,
  getHostedBrowserPage,
  handleBrowserPageCommand,
  hostedPageUserAgent,
  mountBrowserPageHost,
  subscribeHostedBrowserPages,
  type HostedWebviewElement,
} from "./page-host";

type Listener = (event: Event) => void;

/** A webview tag as the host module touches it: events, a size, the navigation methods. */
class FakeWebview {
  public readonly listeners = new Map<string, Set<Listener>>();
  public loaded: string[] = [];
  public actions: string[] = [];
  public scripts: string[] = [];
  public title = "A page";
  public attached = false;
  public width = 800;
  public height = 600;
  public clientWidth = 800;
  public clientHeight = 600;
  public removed = false;

  public addEventListener(type: string, listener: Listener): void {
    let listeners = this.listeners.get(type);
    if (!listeners) {
      listeners = new Set();
      this.listeners.set(type, listeners);
    }
    listeners.add(listener);
  }

  public removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }

  public dispatch(type: string, fields: Record<string, unknown> = {}): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener({ type, ...fields } as unknown as Event);
    }
  }

  public getBoundingClientRect(): DOMRect {
    return { width: this.width, height: this.height } as DOMRect;
  }

  public getWebContentsId(): number {
    if (!this.attached) throw new Error("not attached");
    return 7;
  }

  public loadURL(url: string): Promise<void> {
    this.loaded.push(url);
    return Promise.resolve();
  }

  public getTitle(): string {
    return this.title;
  }

  public goBack(): void {
    this.actions.push("back");
  }

  public goForward(): void {
    this.actions.push("forward");
  }

  public reload(): void {
    this.actions.push("reload");
  }

  public executeJavaScript(code: string): Promise<unknown> {
    this.scripts.push(code);
    return Promise.resolve(code.length);
  }

  public remove(): void {
    this.removed = true;
  }

  public listenerCount(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }
}

/**
 * A webview with Electron's own order: the element can tell its guest's id before the guest's
 * `did-attach`, and only at that `did-attach` does the main process start loading the `src`.
 */
class SrcLoadingWebview extends FakeWebview {
  public url = "";
  public loading = false;

  public getURL(): string {
    if (!this.attached) throw new Error("not attached");
    return this.url;
  }

  public isLoading(): boolean {
    return this.loading;
  }
}

class FakeClient {
  public readonly responses: BrowserPageCommandResponse["payload"][] = [];
  public readonly events: Array<{ pageId: string; event: BrowserPageEvent }> = [];

  public sendBrowserPageCommandResponse(payload: BrowserPageCommandResponse["payload"]): void {
    this.responses.push(payload);
  }

  public sendBrowserPageEvent(pageId: string, event: BrowserPageEvent): void {
    this.events.push({ pageId, event });
  }

  public eventsOfKind<K extends BrowserPageEvent["kind"]>(kind: K) {
    return this.events
      .map((entry) => entry.event)
      .filter((event): event is Extract<BrowserPageEvent, { kind: K }> => event.kind === kind);
  }
}

function createBridge() {
  const calls: Array<{ method: string; params?: Record<string, unknown> }> = [];
  const attached: string[] = [];
  const detached: string[] = [];
  const registered: Array<{ browserId: string; workspaceId: string; webContentsId: number }> = [];
  /** Registrations and protocol attaches in the order the main process hears them. */
  const order: string[] = [];
  const bridge = {
    registerAttachedBrowser: vi.fn(
      async (input: { browserId: string; workspaceId: string; webContentsId: number }) => {
        registered.push(input);
        order.push(`register:${input.browserId}`);
      },
    ),
    cdpAttach: vi.fn(async (browserId: string) => {
      attached.push(browserId);
      order.push(`attach:${browserId}`);
      return true;
    }),
    cdpSend: vi.fn(async (_browserId: string, method: string, params?: Record<string, unknown>) => {
      calls.push({ method, ...(params ? { params } : {}) });
      return { method };
    }),
    cdpDetach: vi.fn(async (browserId: string) => {
      detached.push(browserId);
      return true;
    }),
  };
  return { bridge, calls, attached, detached, registered, order };
}

function createContext(options: { attachTimeoutMs?: number; webview?: FakeWebview } = {}) {
  const client = new FakeClient();
  const { bridge, calls, attached, detached, registered, order } = createBridge();
  const webview = options.webview ?? new FakeWebview();
  const created: Array<{ browserId: string; workspaceId: string }> = [];
  const context = {
    client,
    bridge,
    attachTimeoutMs: options.attachTimeoutMs ?? 1_000,
    createWebview: (input: { browserId: string; workspaceId: string }) => {
      created.push(input);
      return webview as unknown as HostedWebviewElement;
    },
  };
  return { context, client, webview, calls, attached, detached, registered, order, created };
}

function request(pageId: string, command: BrowserPageCommand, requestId = `req-${command.kind}`) {
  return {
    type: "browser.page.command.request",
    requestId,
    pageId,
    command,
  } as BrowserPageCommandRequest;
}

async function openPage(harness: ReturnType<typeof createContext>, pageId = "page-1") {
  const opening = handleBrowserPageCommand(
    harness.context,
    request(pageId, {
      kind: "open",
      browserId: "tab-1",
      workspaceId: "ws",
      viewport: { mode: "responsive" },
    }),
  );
  await Promise.resolve();
  harness.webview.attached = true;
  harness.webview.dispatch("did-attach");
  await opening;
}

afterEach(() => {
  clearHostedBrowserPagesForTests();
});

describe("handleBrowserPageCommand", () => {
  test("open makes the webview, waits for it to attach, opens its protocol and reports its size", async () => {
    const harness = createContext();
    const changes = vi.fn();
    subscribeHostedBrowserPages(changes);
    await openPage(harness);

    expect(harness.created).toEqual([{ browserId: "tab-1", workspaceId: "ws" }]);
    expect(harness.attached).toEqual(["tab-1"]);
    expect(harness.client.responses).toEqual([{ requestId: "req-open", pageId: "page-1" }]);
    expect(harness.client.eventsOfKind("resized")).toEqual([
      { kind: "resized", width: 800, height: 600, deviceScaleFactor: 1 },
    ]);
    expect(getHostedBrowserPage("tab-1")).toMatchObject({
      pageId: "page-1",
      browserId: "tab-1",
      workspaceId: "ws",
      viewport: { mode: "responsive" },
    });
    expect(changes).toHaveBeenCalled();
  });

  test("open registers the guest with the main process before it opens the guest's protocol", async () => {
    const harness = createContext();
    await openPage(harness);

    expect(harness.registered).toEqual([
      { browserId: "tab-1", workspaceId: "ws", webContentsId: 7 },
    ]);
    expect(harness.order).toEqual(["register:tab-1", "attach:tab-1"]);
  });

  test("a guest whose id Electron tells only after did-attach is still registered, then attached", async () => {
    const harness = createContext();
    const opening = handleBrowserPageCommand(
      harness.context,
      request("page-1", {
        kind: "open",
        browserId: "tab-1",
        workspaceId: "ws",
        viewport: { mode: "responsive" },
      }),
    );
    await Promise.resolve();
    // Electron 44 at times fires did-attach while getWebContentsId() still throws.
    harness.webview.dispatch("did-attach");
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(harness.order).toEqual([]);
    harness.webview.attached = true;
    await opening;

    expect(harness.client.responses).toEqual([{ requestId: "req-open", pageId: "page-1" }]);
    expect(harness.order).toEqual(["register:tab-1", "attach:tab-1"]);
    expect(getHostedBrowserPage("tab-1")).not.toBeNull();
  });

  test("a registration the main process refuses fails the open and leaves nothing behind", async () => {
    const harness = createContext();
    harness.context.bridge.registerAttachedBrowser.mockRejectedValueOnce(
      new Error("Attached browser registration was rejected"),
    );
    harness.webview.attached = true;
    await handleBrowserPageCommand(
      harness.context,
      request("page-1", {
        kind: "open",
        browserId: "tab-1",
        workspaceId: "ws",
        viewport: { mode: "responsive" },
      }),
    );

    expect(harness.client.responses[0]).toMatchObject({
      requestId: "req-open",
      error: "Attached browser registration was rejected",
    });
    expect(harness.attached).toEqual([]);
    expect(getHostedBrowserPage("tab-1")).toBeNull();
  });

  test("open answers only once the webview's src has loaded, so the daemon's goto is not overtaken by it", async () => {
    // The owner's window, 2026-12-04: a tab created at https://example.com/ stayed on about:blank
    // and could not go back; the id came before the guest's did-attach, `open` answered at once,
    // and the src load the main process starts at did-attach replaced the daemon's goto.
    const webview = new SrcLoadingWebview();
    webview.attached = true;
    const harness = createContext({ webview });
    const opening = handleBrowserPageCommand(
      harness.context,
      request("page-1", {
        kind: "open",
        browserId: "tab-1",
        workspaceId: "ws",
        viewport: { mode: "responsive" },
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(harness.order).toEqual(["register:tab-1", "attach:tab-1"]);
    expect(harness.client.responses).toEqual([]);

    // The guest's did-attach: the main process starts loading the webview's src.
    webview.url = "about:blank";
    webview.loading = true;
    webview.dispatch("did-attach");
    webview.dispatch("did-start-loading");
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(harness.client.responses).toEqual([]);

    webview.loading = false;
    webview.dispatch("did-stop-loading");
    await opening;
    expect(harness.client.responses).toEqual([{ requestId: "req-open", pageId: "page-1" }]);
  });

  test("a webview whose src never loads fails the open and leaves nothing behind", async () => {
    const webview = new SrcLoadingWebview();
    webview.attached = true;
    const harness = createContext({ attachTimeoutMs: 20, webview });
    await handleBrowserPageCommand(
      harness.context,
      request("page-1", {
        kind: "open",
        browserId: "tab-1",
        workspaceId: "ws",
        viewport: { mode: "responsive" },
      }),
    );

    expect(harness.client.responses[0]).toMatchObject({
      requestId: "req-open",
      error: expect.stringContaining("did not load its first page within 20 ms"),
    });
    expect(harness.detached).toEqual(["tab-1"]);
    expect(getHostedBrowserPage("tab-1")).toBeNull();
  });

  test("a webview that never attaches fails the open and leaves nothing behind", async () => {
    const harness = createContext({ attachTimeoutMs: 20 });
    await handleBrowserPageCommand(
      harness.context,
      request("page-1", {
        kind: "open",
        browserId: "tab-1",
        workspaceId: "ws",
        viewport: { mode: "responsive" },
      }),
    );
    expect(harness.client.responses[0]).toMatchObject({
      requestId: "req-open",
      error: expect.stringContaining("did not attach within 20 ms"),
    });
    expect(getHostedBrowserPage("tab-1")).toBeNull();
    expect(harness.attached).toEqual([]);
  });

  test("the page's doings reach the daemon as events", async () => {
    const harness = createContext();
    await openPage(harness);
    const { webview } = harness;
    webview.dispatch("did-navigate", { url: "https://a.test/" });
    webview.dispatch("dom-ready");
    webview.dispatch("did-stop-loading");
    webview.dispatch("console-message", {
      level: 3,
      message: "boom",
      line: 12,
      sourceId: "https://a.test/app.js",
    });
    webview.dispatch("render-process-gone");
    const kinds = harness.client.events.map((entry) => entry.event.kind);
    expect(kinds).toEqual(["resized", "navigated", "domcontentloaded", "load", "console", "crash"]);
    expect(harness.client.eventsOfKind("navigated")).toEqual([
      { kind: "navigated", url: "https://a.test/" },
    ]);
    expect(harness.client.eventsOfKind("console")).toEqual([
      { kind: "console", level: "error", text: "boom", url: "https://a.test/app.js", line: 12 },
    ]);
    for (const entry of harness.client.events) expect(entry.pageId).toBe("page-1");
  });

  test("goto, title, evaluate and a protocol command drive the webview and answer", async () => {
    const harness = createContext();
    await openPage(harness);
    await handleBrowserPageCommand(
      harness.context,
      request("page-1", { kind: "goto", url: "https://b.test/" }),
    );
    await handleBrowserPageCommand(harness.context, request("page-1", { kind: "title" }));
    await handleBrowserPageCommand(
      harness.context,
      request("page-1", { kind: "evaluate", code: "1+1" }),
    );
    await handleBrowserPageCommand(
      harness.context,
      request("page-1", { kind: "cdp", method: "Page.enable", params: { a: 1 } }),
    );
    expect(harness.webview.loaded).toEqual(["https://b.test/"]);
    expect(harness.webview.scripts).toEqual(["1+1"]);
    expect(harness.calls).toEqual([{ method: "Page.enable", params: { a: 1 } }]);
    expect(harness.client.responses.slice(1)).toEqual([
      { requestId: "req-goto", pageId: "page-1" },
      { requestId: "req-title", pageId: "page-1", result: "A page" },
      { requestId: "req-evaluate", pageId: "page-1", result: 3 },
      { requestId: "req-cdp", pageId: "page-1", result: { method: "Page.enable" } },
    ]);
  });

  test("back answers once the page stops loading, or at once when nothing starts", async () => {
    const harness = createContext();
    await openPage(harness);
    const back = handleBrowserPageCommand(harness.context, request("page-1", { kind: "back" }));
    expect(harness.webview.actions).toEqual(["back"]);
    harness.webview.dispatch("did-start-loading");
    await Promise.resolve();
    expect(
      harness.client.responses.find((response) => response.requestId === "req-back"),
    ).toBeUndefined();
    harness.webview.dispatch("did-stop-loading");
    await back;
    expect(harness.client.responses.at(-1)).toEqual({ requestId: "req-back", pageId: "page-1" });

    const reload = handleBrowserPageCommand(harness.context, request("page-1", { kind: "reload" }));
    await reload;
    expect(harness.webview.actions).toEqual(["back", "reload"]);
  });

  test("a fixed viewport is the page's size, and set_viewport reports the new one", async () => {
    const harness = createContext();
    await openPage(harness);
    await handleBrowserPageCommand(
      harness.context,
      request("page-1", {
        kind: "set_viewport",
        viewport: { mode: "fixed", width: 390, height: 844 },
      }),
    );
    expect(getHostedBrowserPage("tab-1")?.viewport).toEqual({
      mode: "fixed",
      width: 390,
      height: 844,
    });
    expect(harness.client.eventsOfKind("resized").at(-1)).toEqual({
      kind: "resized",
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
    });
  });

  test("close detaches the protocol, removes the webview and forgets the page; a command for it fails after", async () => {
    const harness = createContext();
    await openPage(harness);
    await handleBrowserPageCommand(harness.context, request("page-1", { kind: "close" }));
    expect(harness.detached).toEqual(["tab-1"]);
    expect(getHostedBrowserPage("tab-1")).toBeNull();
    expect(harness.webview.listenerCount("did-navigate")).toBe(0);
    await handleBrowserPageCommand(harness.context, request("page-1", { kind: "title" }));
    expect(harness.client.responses.at(-1)).toMatchObject({
      requestId: "req-title",
      error: "The browser tab's page is not open in this window",
    });
  });

  test("a webview destroyed under the page tells the daemon the page closed", async () => {
    const harness = createContext();
    await openPage(harness);
    harness.webview.dispatch("destroyed");
    expect(harness.client.eventsOfKind("close")).toEqual([{ kind: "close" }]);
    expect(getHostedBrowserPage("tab-1")).toBeNull();
  });
});

describe("mountBrowserPageHost", () => {
  function createDaemonClient() {
    const client = new FakeClient();
    let handler: ((message: BrowserPageCommandRequest) => void) | null = null;
    const released = vi.fn(async () => {});
    const registrations: Array<{ hostKind: string; userAgent?: string }> = [];
    const daemon = Object.assign(client, {
      registerBrowserPageHost: (registration: { hostKind: string; userAgent?: string }) => {
        registrations.push(registration);
        return {
          subscriptionId: "sub-1",
          ready: Promise.resolve({ subscriptionId: "sub-1" }),
          subscribe: (observer: { update: (message: BrowserPageCommandRequest) => void }) => {
            handler = observer.update;
            return () => {
              handler = null;
            };
          },
          release: released,
        };
      },
    });
    return {
      daemon,
      client,
      registrations,
      released,
      deliver: (message: BrowserPageCommandRequest) => handler?.(message),
    };
  }

  test("registers this window with its kind and user agent, serves the daemon's commands and forwards the protocol's events", async () => {
    const { daemon, client, registrations, released, deliver } = createDaemonClient();
    const { bridge, attached } = createBridge();
    let cdpHandler: ((payload: unknown) => void) | null = null;
    const host = {
      browser: bridge,
      events: {
        on: (event: string, handler: (payload: unknown) => void) => {
          expect(event).toBe("browser-cdp");
          cdpHandler = handler;
          return () => {
            cdpHandler = null;
          };
        },
      },
    } as unknown as DesktopHostBridge;
    const webview = new FakeWebview();
    const unmount = mountBrowserPageHost(daemon as never, {
      serverId: "srv",
      getHost: () => host,
      attachTimeoutMs: 1_000,
      createWebview: () => webview as unknown as HostedWebviewElement,
    });
    expect(registrations).toEqual([{ hostKind: "desktop app", userAgent: hostedPageUserAgent() }]);

    deliver(
      request("page-1", {
        kind: "open",
        browserId: "tab-1",
        workspaceId: "ws",
        viewport: { mode: "responsive" },
      }),
    );
    await Promise.resolve();
    webview.attached = true;
    webview.dispatch("did-attach");
    await vi.waitFor(() => expect(client.responses).toHaveLength(1));
    expect(attached).toEqual(["tab-1"]);

    (cdpHandler as unknown as ((payload: unknown) => void) | null)?.({
      browserId: "tab-1",
      method: "Page.screencastFrame",
      params: { data: "AAAA" },
    });
    expect(client.eventsOfKind("cdp")).toEqual([
      { kind: "cdp", method: "Page.screencastFrame", params: { data: "AAAA" } },
    ]);
    (cdpHandler as unknown as ((payload: unknown) => void) | null)?.({
      browserId: "unknown",
      method: "Page.loadEventFired",
      params: {},
    });
    expect(client.eventsOfKind("cdp")).toHaveLength(1);

    unmount();
    expect(released).toHaveBeenCalledTimes(1);
    expect(getHostedBrowserPage("tab-1")).toBeNull();
  });

  test("a runtime without the protocol bridge hosts nothing", () => {
    const { daemon, registrations } = createDaemonClient();
    const unmount = mountBrowserPageHost(daemon as never, {
      serverId: "srv",
      getHost: () => ({ browser: {} }) as DesktopHostBridge,
    });
    expect(registrations).toEqual([]);
    unmount();
  });
});

describe("hostedPageUserAgent", () => {
  test("drops the app's and Electron's marks and keeps Chrome's", () => {
    expect(
      hostedPageUserAgent(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) GrouponDeskWork/0.13.1 Chrome/152.0.7977.76 Electron/44.2.0 Safari/537.36",
      ),
    ).toBe(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.76 Safari/537.36",
    );
  });
});
