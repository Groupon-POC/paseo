// Added for Groupon Desk (fork of Paseo, Apache-2.0): one session's side of hosting browser pages: the owner's window on this Mac registers as the page host, answers the daemon's page commands and reports the pages' events.
import type pino from "pino";
import type { DaemonPermission } from "@getpaseo/protocol/messages";
import type {
  BrowserPageCommandResponse,
  BrowserPageEventMessage,
  BrowserPageHostRegisterRequest,
  SessionInboundMessage,
  SessionOutboundMessage,
} from "@getpaseo/protocol/messages";
import type { SessionDelivery } from "../server/session/owned-subscriptions/index.js";
import type { WindowBrowserRuntime } from "./window-browser-runtime.js";

export const BROWSER_PAGE_HOST_FAMILY = "browser-page-host";
export const BROWSER_PAGE_HOST_UNAVAILABLE_MESSAGE =
  "This daemon does not take browser pages from a window";
export const BROWSER_PAGE_HOST_OWNER_ONLY_MESSAGE =
  "Hosting browser pages is only available to this Mac's owner";

const OWNER_PERMISSION: DaemonPermission = "daemon.manage";

export interface BrowserPageHostControllerOptions {
  runtime: WindowBrowserRuntime | null | undefined;
  /** The app's client id: the host is the window, whatever socket it is on right now. */
  clientId: string;
  emit: (msg: SessionOutboundMessage) => void;
  allowsPermission: (permission: DaemonPermission) => boolean;
  sessionLogger: pino.Logger;
}

type PageHostMessage =
  | BrowserPageHostRegisterRequest
  | BrowserPageCommandResponse
  | BrowserPageEventMessage;

const PAGE_HOST_MESSAGE_TYPES = new Set<PageHostMessage["type"]>([
  "browser.page_host.register.request",
  "browser.page.command.response",
  "browser.page.event",
]);

function isPageHostMessage(msg: SessionInboundMessage): msg is PageHostMessage {
  return PAGE_HOST_MESSAGE_TYPES.has(msg.type as PageHostMessage["type"]);
}

export class BrowserPageHostController {
  private readonly runtime: WindowBrowserRuntime | null;
  private readonly clientId: string;
  private readonly emit: (msg: SessionOutboundMessage) => void;
  private readonly allowsPermission: (permission: DaemonPermission) => boolean;
  private readonly sessionLogger: pino.Logger;

  public constructor(options: BrowserPageHostControllerOptions) {
    this.runtime = options.runtime ?? null;
    this.clientId = options.clientId;
    this.emit = options.emit;
    this.allowsPermission = options.allowsPermission;
    this.sessionLogger = options.sessionLogger;
  }

  public dispatch(
    msg: SessionInboundMessage,
    ownership: SessionDelivery,
  ): Promise<void> | undefined {
    if (!isPageHostMessage(msg)) return undefined;
    switch (msg.type) {
      case "browser.page_host.register.request":
        return this.register(msg, ownership);
      case "browser.page.command.response":
        if (this.isHost(ownership)) this.runtime?.receiveResponse(msg, this.clientId);
        return Promise.resolve();
      case "browser.page.event":
        if (this.isHost(ownership))
          this.runtime?.receiveEvent(msg.pageId, msg.event, this.clientId);
        return Promise.resolve();
      default:
        return undefined;
    }
  }

  /** Only a window that registered on this connection is heard about pages. */
  private isHost(ownership: SessionDelivery): boolean {
    const source = ownership.currentSource;
    if (!source) return false;
    return ownership.subscriptionIds(source, BROWSER_PAGE_HOST_FAMILY).length > 0;
  }

  private async register(
    msg: BrowserPageHostRegisterRequest,
    ownership: SessionDelivery,
  ): Promise<void> {
    if (!this.runtime) throw new Error(BROWSER_PAGE_HOST_UNAVAILABLE_MESSAGE);
    if (!this.allowsPermission(OWNER_PERMISSION)) {
      throw new Error(BROWSER_PAGE_HOST_OWNER_ONLY_MESSAGE);
    }
    let unregister: (() => void) | undefined;
    const owner = ownership.begin(BROWSER_PAGE_HOST_FAMILY, undefined, () => unregister?.());
    try {
      unregister = this.runtime.registerHost({
        clientId: this.clientId,
        hostKind: msg.hostKind,
        userAgent: msg.userAgent ?? null,
        send: (message) => owner.emit(message),
      });
      this.emit({
        type: "browser.page_host.register.response",
        payload: { requestId: msg.requestId, subscriptionId: owner.responseId },
      });
      this.sessionLogger.info({ hostKind: msg.hostKind }, "browser_page_host_session_registered");
    } catch (error) {
      await owner.release();
      throw error;
    }
  }
}
