// Added for Groupon Desk (fork of Paseo, Apache-2.0): the slice of a browser the daemon's tab manager needs, so the manager is proven against a fake and Playwright stays behind one adapter.

export interface DaemonBrowserDialog {
  type(): string;
  message(): string;
  defaultValue(): string;
  accept(): Promise<void>;
  dismiss(): Promise<void>;
}

export interface DaemonBrowserConsoleMessage {
  type(): string;
  text(): string;
  location(): { url: string; lineNumber: number };
}

export interface DaemonBrowserPageEvents {
  load: () => void;
  domcontentloaded: () => void;
  close: () => void;
  crash: () => void;
  /** The main frame committed a navigation to this address. */
  navigated: (url: string) => void;
  console: (message: DaemonBrowserConsoleMessage) => void;
  dialog: (dialog: DaemonBrowserDialog) => void;
  /** The page opened another page (window.open, a target=_blank link). */
  popup: (page: DaemonBrowserPage) => void;
}

/** One Chrome DevTools Protocol session, bound to one page. */
export interface DaemonCdpSession {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
  on(event: string, listener: (params: Record<string, unknown>) => void): void;
  off(event: string, listener: (params: Record<string, unknown>) => void): void;
  detach(): Promise<void>;
}

export interface DaemonBrowserPage {
  url(): string;
  title(): Promise<string>;
  /** Resolves once the page's load event fired; rejects when the navigation failed. */
  goto(url: string): Promise<void>;
  goBack(): Promise<void>;
  goForward(): Promise<void>;
  reload(): Promise<void>;
  /** Evaluates a JavaScript expression in the page and returns its JSON-serializable value. */
  evaluate(code: string): Promise<unknown>;
  screenshotPng(): Promise<Uint8Array>;
  bringToFront(): Promise<void>;
  createCdpSession(): Promise<DaemonCdpSession>;
  close(): Promise<void>;
  isClosed(): boolean;
  on<K extends keyof DaemonBrowserPageEvents>(event: K, listener: DaemonBrowserPageEvents[K]): void;
}

export interface DaemonBrowserInstance {
  /** The browser's user agent with no trace of headless mode, applied to every page. */
  readonly userAgent: string;
  newPage(): Promise<DaemonBrowserPage>;
  onDisconnected(listener: () => void): void;
  close(): Promise<void>;
}

export interface DaemonBrowserLaunch {
  instance: DaemonBrowserInstance;
  executable: string;
  headless: boolean;
  profilePath: string;
}

export interface DaemonBrowserCapabilityState {
  enabled: boolean;
  reason: string;
}

export interface DaemonBrowserRuntime {
  capabilityState(): DaemonBrowserCapabilityState;
  launch(): Promise<DaemonBrowserLaunch>;
}
