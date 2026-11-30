// Added for Groupon Desk (fork of Paseo, Apache-2.0): the automation engine's view of one daemon-hosted tab, over its page and Chrome DevTools Protocol session.
import type {
  BrowserAutomationConsoleLogEntry,
  BrowserAutomationDialogEvent,
} from "@getpaseo/protocol/browser-automation/rpc-schemas";
import type { CdpSessionQueue } from "./automation/cdp-session-queue.js";
import type { TabContents, TabImage } from "./automation/service.js";
import type { IsolatedKeyboardInputEvent } from "./automation/trusted-input.js";
import { assertAllowedBrowserUrl } from "./browser-url.js";
import type { DaemonBrowserPage, DaemonCdpSession } from "./browser-runtime.js";
import { engineKeyEventToCdp } from "./input-mapping.js";

/** What the manager knows about a live tab, as the engine adapter reads it. */
export interface DaemonTabContentsSource {
  readonly numericId: number;
  readonly page: DaemonBrowserPage;
  readonly cdp: DaemonCdpSession;
  readonly cdpQueue: CdpSessionQueue;
  url(): string;
  title(): string;
  canGoBack(): boolean;
  canGoForward(): boolean;
  isLoading(): boolean;
  isClosed(): boolean;
  pageSize(): { width: number; height: number } | null;
  /** Navigates and resolves once the page loaded; the caller already checked the scheme. */
  navigateTo(url: string): Promise<void>;
  goBack(): void;
  goForward(): void;
  reload(): void;
  consoleMessages(): BrowserAutomationConsoleLogEntry[];
  captureDialogs<T>(
    task: () => Promise<T>,
  ): Promise<{ result: T; dialogs: BrowserAutomationDialogEvent[] }>;
  touch(): void;
  reportInputFailure(error: unknown): void;
}

export function createDaemonTabContents(source: DaemonTabContentsSource): TabContents {
  const sendDebugCommand = (command: string, params?: Record<string, unknown>) =>
    source.cdpQueue.run(() => source.cdp.send(command, params));
  return {
    id: source.numericId,
    getURL: () => source.url(),
    getTitle: () => source.title(),
    canGoBack: () => source.canGoBack(),
    canGoForward: () => source.canGoForward(),
    isLoading: () => source.isLoading(),
    isDestroyed: () => source.isClosed(),
    executeJavaScript: (code) => {
      source.touch();
      return source.page.evaluate(code);
    },
    loadURL: async (url) => {
      source.touch();
      await source.navigateTo(assertAllowedBrowserUrl(url));
    },
    goBack: () => source.goBack(),
    goForward: () => source.goForward(),
    reload: () => source.reload(),
    captureFrame: async (signal): Promise<TabImage> => {
      signal.throwIfAborted();
      const bytes = await source.page.screenshotPng();
      const size = source.pageSize() ?? { width: 0, height: 0 };
      return { toPNG: () => bytes, getSize: () => size };
    },
    invalidate: () => {},
    withFrameProduction: (capture) => capture(),
    sendInputEvent: (event: IsolatedKeyboardInputEvent) => {
      const command = engineKeyEventToCdp(event);
      if (!command) return;
      source.touch();
      void sendDebugCommand(command.method, command.params).catch((error) =>
        source.reportInputFailure(error),
      );
    },
    insertText: async (text) => {
      source.touch();
      await sendDebugCommand("Input.insertText", { text });
    },
    getConsoleMessages: () => source.consoleMessages(),
    captureDialogs: (task) => source.captureDialogs(task),
    sendDebugCommand,
  };
}
