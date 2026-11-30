// Added for Groupon Desk (fork of Paseo, Apache-2.0): one session's view of the daemon's browser tabs: the tab list it watches, the streams it views with their flow control, the input it sends; the owner's sessions only.
import type pino from "pino";
import type { DaemonPermission } from "@getpaseo/protocol/messages";
import { encodeBrowserFrame } from "@getpaseo/protocol/binary-frames/index";
import type {
  BrowserCloseTabRequest,
  BrowserCreateTabRequest,
  BrowserInput,
  BrowserListTabsRequest,
  BrowserNavigateRequest,
  BrowserSetViewportRequest,
  BrowserStreamAck,
  BrowserStreamSubscribeRequest,
  BrowserStreamViewer,
  BrowserTabsSubscribeRequest,
  SessionInboundMessage,
  SessionOutboundMessage,
} from "../server/messages.js";
import type {
  OwnedSubscription,
  SessionDelivery,
} from "../server/session/owned-subscriptions/index.js";
import type {
  DaemonBrowserManager,
  DaemonBrowserScreencastFrame,
  DaemonBrowserScreencastHandle,
  DaemonBrowserScreencastRequest,
} from "./daemon-browser-manager.js";
import { sanitizedErrorMessage } from "./browser-url.js";

const MAX_BROWSER_STREAM_SLOTS = 256;
const MAX_SCREENCAST_WIDTH = 2560;
const MAX_SCREENCAST_HEIGHT = 1600;
const DEFAULT_JPEG_QUALITY = 60;
export const BROWSER_FRAME_ACK_TIMEOUT_MS = 1_000;
/** Frames a viewer may hold unacknowledged: two keep the pipe full while one is decoding. */
export const MAX_BROWSER_FRAMES_IN_FLIGHT = 2;
export const MAX_BROWSER_CLIENT_BUFFERED_BYTES = 4 * 1024 * 1024;
const BACKPRESSURE_RETRY_MS = 100;
export const BROWSER_OWNER_ONLY_MESSAGE = "Browser tabs are only available to this Mac's owner";
const BROWSER_UNAVAILABLE_MESSAGE = "Browser tabs are not available on this daemon";
const OWNER_PERMISSION: DaemonPermission = "daemon.manage";

export interface BrowserSessionControllerOptions {
  manager: DaemonBrowserManager | null | undefined;
  emit: (msg: SessionOutboundMessage) => void;
  hasBinaryChannel: () => boolean;
  allowsPermission: (permission: DaemonPermission) => boolean;
  sessionLogger: pino.Logger;
  getClientBufferedAmount?: (source: object) => number | null;
  now?: () => number;
}

type BrowserDispatchableMessage =
  | BrowserListTabsRequest
  | BrowserTabsSubscribeRequest
  | BrowserCreateTabRequest
  | BrowserCloseTabRequest
  | BrowserNavigateRequest
  | BrowserSetViewportRequest
  | BrowserStreamSubscribeRequest
  | BrowserStreamAck
  | BrowserInput;

const BROWSER_MESSAGE_TYPES: ReadonlySet<BrowserDispatchableMessage["type"]> = new Set([
  "browser.list_tabs.request",
  "browser.tabs.subscribe.request",
  "browser.create_tab.request",
  "browser.close_tab.request",
  "browser.navigate.request",
  "browser.set_viewport.request",
  "browser.stream.subscribe.request",
  "browser.stream.ack",
  "browser.input",
]);

interface ActiveBrowserStream {
  browserId: string;
  slot: number;
  owner: OwnedSubscription;
  viewer: BrowserStreamViewer;
  handle: DaemonBrowserScreencastHandle | null;
  nextSeq: number;
  /** Sent and not yet acknowledged, oldest first, at most MAX_BROWSER_FRAMES_IN_FLIGHT. */
  inFlight: Array<{ seq: number; sentAt: number }>;
  lastAckedSeq: number;
  pendingFrame: DaemonBrowserScreencastFrame | null;
  retryTimer: ReturnType<typeof setTimeout> | null;
  ended: boolean;
  /** False until the subscribe response named the slot: a frame before it would be lost. */
  attached: boolean;
}

export interface BrowserSessionControllerMetrics {
  tabsSubscriptionCount: number;
  streamSubscriptionCount: number;
}

export function screencastRequestForViewer(
  viewer: BrowserStreamViewer,
): DaemonBrowserScreencastRequest {
  const dpr = viewer.deviceScaleFactor ?? 1;
  return {
    maxWidth: Math.min(Math.max(1, Math.round(viewer.width * dpr)), MAX_SCREENCAST_WIDTH),
    maxHeight: Math.min(Math.max(1, Math.round(viewer.height * dpr)), MAX_SCREENCAST_HEIGHT),
    quality: viewer.quality ?? DEFAULT_JPEG_QUALITY,
  };
}

export class BrowserSessionController {
  private readonly manager: DaemonBrowserManager | null;
  private readonly emit: (msg: SessionOutboundMessage) => void;
  private readonly hasBinaryChannel: () => boolean;
  private readonly allowsPermission: (permission: DaemonPermission) => boolean;
  private readonly sessionLogger: pino.Logger;
  private readonly getClientBufferedAmount: (source: object) => number | null;
  private readonly now: () => number;
  private readonly activeStreams = new Map<number, ActiveBrowserStream>();
  private readonly tabsSubscriptions = new Set<string>();
  private nextSlot = 0;

  public constructor(options: BrowserSessionControllerOptions) {
    this.manager = options.manager ?? null;
    this.emit = options.emit;
    this.hasBinaryChannel = options.hasBinaryChannel;
    this.allowsPermission = options.allowsPermission;
    this.sessionLogger = options.sessionLogger;
    this.getClientBufferedAmount = options.getClientBufferedAmount ?? (() => 0);
    this.now = options.now ?? (() => Date.now());
  }

  public getMetrics(): BrowserSessionControllerMetrics {
    return {
      tabsSubscriptionCount: this.tabsSubscriptions.size,
      streamSubscriptionCount: this.activeStreams.size,
    };
  }

  public dispatch(
    msg: SessionInboundMessage,
    ownership: SessionDelivery,
  ): Promise<void> | undefined {
    if (!isBrowserMessage(msg)) return undefined;
    const refusal = this.refusalFor();
    switch (msg.type) {
      case "browser.list_tabs.request":
        return this.handleListTabs(msg, refusal);
      case "browser.tabs.subscribe.request":
        return this.handleTabsSubscribe(msg, ownership, refusal);
      case "browser.create_tab.request":
        return this.handleCreateTab(msg, refusal);
      case "browser.close_tab.request":
        return this.handleCloseTab(msg, refusal);
      case "browser.navigate.request":
        return this.handleNavigate(msg, refusal);
      case "browser.set_viewport.request":
        return this.handleSetViewport(msg, refusal);
      case "browser.stream.subscribe.request":
        return this.handleStreamSubscribe(msg, ownership, refusal);
      case "browser.stream.ack":
        if (!refusal && ownership.currentSource) this.handleAck(msg, ownership.currentSource);
        return undefined;
      case "browser.input":
        if (!refusal) this.handleInput(msg);
        return undefined;
      default:
        return undefined;
    }
  }

  public dispose(): void {
    for (const stream of this.activeStreams.values()) {
      void stream.owner
        .release()
        .catch((error) =>
          this.sessionLogger.warn(
            { error: sanitizedErrorMessage(error) },
            "Failed to release browser stream",
          ),
        );
    }
  }

  /** Why a request is refused outright, or null when the session may use the daemon's browser. */
  private refusalFor(): string | null {
    if (!this.manager) return BROWSER_UNAVAILABLE_MESSAGE;
    if (!this.allowsPermission(OWNER_PERMISSION)) return BROWSER_OWNER_ONLY_MESSAGE;
    return null;
  }

  private async handleListTabs(msg: BrowserListTabsRequest, refusal: string | null): Promise<void> {
    this.emit({
      type: "browser.list_tabs.response",
      payload: {
        requestId: msg.requestId,
        workspaceId: msg.workspaceId,
        tabs: refusal || !this.manager ? [] : this.manager.listTabs(msg.workspaceId),
        error: refusal,
      },
    });
  }

  private async handleTabsSubscribe(
    msg: BrowserTabsSubscribeRequest,
    ownership: SessionDelivery,
    refusal: string | null,
  ): Promise<void> {
    if (refusal || !this.manager) {
      if (msg.requestId) {
        this.emit({
          type: "rpc_error",
          payload: {
            requestId: msg.requestId,
            requestType: msg.type,
            error: refusal ?? BROWSER_UNAVAILABLE_MESSAGE,
            code: "access_denied",
          },
        });
      }
      return;
    }
    const manager = this.manager;
    let unsubscribe: (() => void) | undefined;
    const owner = ownership.begin(
      "browser-tabs",
      undefined,
      (id) => {
        this.tabsSubscriptions.delete(id);
        unsubscribe?.();
      },
      `browser-tabs:${msg.workspaceId}`,
    );
    this.tabsSubscriptions.add(owner.id);
    const snapshot = (requestId?: string) => {
      if (owner.signal.aborted) return;
      owner.emit({
        type: "browser.tabs.changed",
        payload: {
          ...(requestId ? { requestId } : {}),
          workspaceId: msg.workspaceId,
          tabs: manager.listTabs(msg.workspaceId),
        },
      });
    };
    unsubscribe = manager.onTabsChanged(msg.workspaceId, () => snapshot());
    snapshot(msg.requestId);
  }

  private async handleCreateTab(
    msg: BrowserCreateTabRequest,
    refusal: string | null,
  ): Promise<void> {
    const respond = (
      tab: Awaited<ReturnType<DaemonBrowserManager["createTab"]>> | null,
      error: string | null,
    ) =>
      this.emit({
        type: "browser.create_tab.response",
        payload: { requestId: msg.requestId, tab, error },
      });
    if (refusal || !this.manager) {
      respond(null, refusal ?? BROWSER_UNAVAILABLE_MESSAGE);
      return;
    }
    try {
      const tab = await this.manager.createTab({
        workspaceId: msg.workspaceId,
        ...(msg.cwd ? { cwd: msg.cwd } : {}),
        ...(msg.url !== undefined ? { url: msg.url } : {}),
      });
      respond(tab, null);
    } catch (error) {
      this.sessionLogger.warn(
        { error: sanitizedErrorMessage(error), workspaceId: msg.workspaceId },
        "Failed to create browser tab",
      );
      respond(null, errorMessage(error));
    }
  }

  private async handleCloseTab(msg: BrowserCloseTabRequest, refusal: string | null): Promise<void> {
    const respond = (success: boolean, error: string | null) =>
      this.emit({
        type: "browser.close_tab.response",
        payload: { requestId: msg.requestId, browserId: msg.browserId, success, error },
      });
    if (refusal || !this.manager) {
      respond(false, refusal ?? BROWSER_UNAVAILABLE_MESSAGE);
      return;
    }
    try {
      await this.manager.closeTab(msg.browserId);
      respond(true, null);
    } catch (error) {
      respond(false, errorMessage(error));
    }
  }

  private async handleNavigate(msg: BrowserNavigateRequest, refusal: string | null): Promise<void> {
    const respond = (success: boolean, error: string | null) =>
      this.emit({
        type: "browser.navigate.response",
        payload: { requestId: msg.requestId, browserId: msg.browserId, success, error },
      });
    if (refusal || !this.manager) {
      respond(false, refusal ?? BROWSER_UNAVAILABLE_MESSAGE);
      return;
    }
    try {
      await this.manager.navigate(msg.browserId, msg.action, msg.url);
      respond(true, null);
    } catch (error) {
      respond(false, errorMessage(error));
    }
  }

  private async handleSetViewport(
    msg: BrowserSetViewportRequest,
    refusal: string | null,
  ): Promise<void> {
    const respond = (success: boolean, error: string | null) =>
      this.emit({
        type: "browser.set_viewport.response",
        payload: { requestId: msg.requestId, browserId: msg.browserId, success, error },
      });
    if (refusal || !this.manager) {
      respond(false, refusal ?? BROWSER_UNAVAILABLE_MESSAGE);
      return;
    }
    try {
      await this.manager.setViewport(msg.browserId, msg.viewport);
      respond(true, null);
    } catch (error) {
      respond(false, errorMessage(error));
    }
  }

  private async handleStreamSubscribe(
    msg: BrowserStreamSubscribeRequest,
    ownership: SessionDelivery,
    refusal: string | null,
  ): Promise<void> {
    const fail = (error: string) =>
      this.emit({
        type: "browser.stream.subscribe.response",
        payload: { browserId: msg.browserId, error, requestId: msg.requestId },
      });
    if (refusal || !this.manager) {
      fail(refusal ?? BROWSER_UNAVAILABLE_MESSAGE);
      return;
    }
    const manager = this.manager;
    if (!manager.getTab(msg.browserId)) {
      fail("Browser tab not found");
      return;
    }
    if (!this.hasBinaryChannel()) {
      fail("Browser streams need a binary channel");
      return;
    }
    const slot = this.allocateSlot();
    if (slot === null) {
      this.sessionLogger.warn(
        { browserId: msg.browserId, activeBrowserStreamCount: this.activeStreams.size },
        "Browser stream slot exhaustion",
      );
      fail("No browser stream slots available");
      return;
    }
    let stream: ActiveBrowserStream | undefined;
    const owner = ownership.begin(
      "browser-stream",
      undefined,
      async () => {
        if (!stream) return;
        this.detachStream(stream);
        await stream.handle?.remove();
      },
      `browser-stream:${msg.browserId}`,
    );
    stream = {
      browserId: msg.browserId,
      slot,
      owner,
      viewer: msg.viewer,
      handle: null,
      nextSeq: 0,
      inFlight: [],
      lastAckedSeq: -1,
      pendingFrame: null,
      retryTimer: null,
      ended: false,
      attached: false,
    };
    const activeStream = stream;
    this.activeStreams.set(slot, activeStream);
    try {
      await manager.setViewerSize(msg.browserId, {
        width: msg.viewer.width,
        height: msg.viewer.height,
        ...(msg.viewer.deviceScaleFactor !== undefined
          ? { deviceScaleFactor: msg.viewer.deviceScaleFactor }
          : {}),
      });
      activeStream.handle = await manager.addScreencastViewer(msg.browserId, {
        ...screencastRequestForViewer(msg.viewer),
        onFrame: (frame) => this.handleFrame(activeStream, frame),
        onEnded: (reason) => this.endStream(activeStream, reason),
      });
    } catch (error) {
      this.detachStream(activeStream);
      await owner.release();
      fail(errorMessage(error));
      return;
    }
    if (this.activeStreams.get(slot) !== activeStream) {
      // Released while the screencast was starting: the handle leaves with it.
      await activeStream.handle.remove();
      return;
    }
    this.sessionLogger.info(
      {
        browserId: msg.browserId,
        slot,
        viewerWidth: msg.viewer.width,
        viewerHeight: msg.viewer.height,
        deviceScaleFactor: msg.viewer.deviceScaleFactor ?? 1,
      },
      "daemon_browser_stream_started",
    );
    this.emit({
      type: "browser.stream.subscribe.response",
      payload: {
        browserId: msg.browserId,
        slot,
        subscriptionId: owner.responseId,
        error: null,
        requestId: msg.requestId,
      },
    });
    activeStream.attached = true;
    const firstFrame = activeStream.pendingFrame ?? manager.getLastScreencastFrame(msg.browserId);
    activeStream.pendingFrame = null;
    if (firstFrame) this.handleFrame(activeStream, firstFrame);
  }

  private handleFrame(stream: ActiveBrowserStream, frame: DaemonBrowserScreencastFrame): void {
    if (this.activeStreams.get(stream.slot) !== stream || stream.ended) return;
    if (!stream.attached) {
      stream.pendingFrame = frame;
      return;
    }
    if (!this.hasFlightCapacity(stream) || this.clientBackedUp(stream)) {
      stream.pendingFrame = frame;
      return;
    }
    this.sendFrame(stream, frame);
  }

  /** Room for another frame; an oldest frame unacknowledged past the timeout counts as lost. */
  private hasFlightCapacity(stream: ActiveBrowserStream): boolean {
    const now = this.now();
    while (
      stream.inFlight.length > 0 &&
      now - stream.inFlight[0]!.sentAt >= BROWSER_FRAME_ACK_TIMEOUT_MS
    ) {
      stream.inFlight.shift();
    }
    return stream.inFlight.length < MAX_BROWSER_FRAMES_IN_FLIGHT;
  }

  private clientBackedUp(stream: ActiveBrowserStream): boolean {
    const buffered = this.getClientBufferedAmount(stream.owner.source);
    return buffered !== null && buffered > MAX_BROWSER_CLIENT_BUFFERED_BYTES;
  }

  private sendFrame(stream: ActiveBrowserStream, frame: DaemonBrowserScreencastFrame): void {
    const seq = stream.nextSeq++;
    stream.inFlight.push({ seq, sentAt: this.now() });
    stream.pendingFrame = null;
    stream.owner.emitBinary(
      encodeBrowserFrame({
        slot: stream.slot,
        header: {
          seq,
          width: frame.width,
          height: frame.height,
          deviceWidth: frame.deviceWidth,
          deviceHeight: frame.deviceHeight,
          deviceScaleFactor: frame.deviceScaleFactor,
          format: "jpeg",
          ...(frame.pageScaleFactor !== undefined
            ? { pageScaleFactor: frame.pageScaleFactor }
            : {}),
          ...(frame.scrollOffsetX !== undefined ? { scrollOffsetX: frame.scrollOffsetX } : {}),
          ...(frame.scrollOffsetY !== undefined ? { scrollOffsetY: frame.scrollOffsetY } : {}),
          timestamp: frame.timestamp,
        },
        image: frame.image,
      }),
    );
  }

  private handleAck(msg: BrowserStreamAck, source: object): void {
    for (const stream of this.activeStreams.values()) {
      if (stream.browserId !== msg.browserId || stream.owner.source !== source) continue;
      if (msg.seq > stream.lastAckedSeq) stream.lastAckedSeq = msg.seq;
      stream.inFlight = stream.inFlight.filter((entry) => entry.seq > msg.seq);
      this.flushPending(stream);
    }
  }

  private flushPending(stream: ActiveBrowserStream): void {
    if (stream.retryTimer) {
      clearTimeout(stream.retryTimer);
      stream.retryTimer = null;
    }
    if (!stream.pendingFrame || !this.hasFlightCapacity(stream)) return;
    if (this.clientBackedUp(stream)) {
      stream.retryTimer = setTimeout(() => {
        stream.retryTimer = null;
        if (this.activeStreams.get(stream.slot) === stream) this.flushPending(stream);
      }, BACKPRESSURE_RETRY_MS);
      return;
    }
    this.sendFrame(stream, stream.pendingFrame);
  }

  private handleInput(msg: BrowserInput): void {
    if (!this.manager) return;
    void this.manager.dispatchInput(msg.browserId, msg.event).catch((error) => {
      this.sessionLogger.warn(
        {
          error: sanitizedErrorMessage(error),
          browserId: msg.browserId,
          eventType: msg.event.type,
        },
        "daemon_browser_input_failed",
      );
    });
    if (msg.event.type === "viewer_size") {
      const request = screencastRequestForViewer({
        width: msg.event.width,
        height: msg.event.height,
        ...(msg.event.deviceScaleFactor !== undefined
          ? { deviceScaleFactor: msg.event.deviceScaleFactor }
          : {}),
      });
      for (const stream of this.activeStreams.values()) {
        if (stream.browserId !== msg.browserId || !stream.handle) continue;
        stream.viewer = {
          ...stream.viewer,
          width: msg.event.width,
          height: msg.event.height,
          ...(msg.event.deviceScaleFactor !== undefined
            ? { deviceScaleFactor: msg.event.deviceScaleFactor }
            : {}),
        };
        void stream.handle
          .update({ ...request, quality: stream.viewer.quality ?? DEFAULT_JPEG_QUALITY })
          .catch((error) =>
            this.sessionLogger.warn(
              { error: sanitizedErrorMessage(error), browserId: msg.browserId },
              "daemon_browser_stream_resize_failed",
            ),
          );
      }
    }
  }

  private endStream(stream: ActiveBrowserStream, reason: string): void {
    if (this.activeStreams.get(stream.slot) !== stream || stream.ended) return;
    stream.ended = true;
    stream.owner.emit({
      type: "browser.stream.ended",
      payload: { browserId: stream.browserId, reason },
    });
    this.detachStream(stream);
    void stream.owner
      .release()
      .catch((error) =>
        this.sessionLogger.warn(
          { error: sanitizedErrorMessage(error) },
          "Failed to release browser stream",
        ),
      );
  }

  private detachStream(stream: ActiveBrowserStream): void {
    if (this.activeStreams.get(stream.slot) === stream) {
      this.activeStreams.delete(stream.slot);
      this.sessionLogger.info(
        { browserId: stream.browserId, slot: stream.slot },
        "daemon_browser_stream_ended",
      );
    }
    if (stream.retryTimer) {
      clearTimeout(stream.retryTimer);
      stream.retryTimer = null;
    }
    stream.pendingFrame = null;
  }

  private allocateSlot(): number | null {
    for (let attempt = 0; attempt < MAX_BROWSER_STREAM_SLOTS; attempt += 1) {
      const slot = (this.nextSlot + attempt) % MAX_BROWSER_STREAM_SLOTS;
      if (this.activeStreams.has(slot)) continue;
      this.nextSlot = (slot + 1) % MAX_BROWSER_STREAM_SLOTS;
      return slot;
    }
    return null;
  }
}

function isBrowserMessage(msg: SessionInboundMessage): msg is BrowserDispatchableMessage {
  return BROWSER_MESSAGE_TYPES.has(msg.type as BrowserDispatchableMessage["type"]);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
