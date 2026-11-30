// Added for Groupon Desk (fork of Paseo, Apache-2.0): one viewer's picture stream of a daemon-hosted browser tab: frames in, drawn in order, each acknowledged only once it is on screen, so the daemon paces itself to this viewer.
import type { BrowserStreamEvent, DaemonClient } from "@getpaseo/client/internal/daemon-client";
import type { BrowserStreamViewer } from "@getpaseo/protocol/messages";
import type { BrowserFrameHeader } from "@getpaseo/protocol/binary-frames/index";

export interface RemoteBrowserFrame {
  header: BrowserFrameHeader;
  /** The picture's bytes, the viewer's own copy. */
  bytes: Uint8Array<ArrayBuffer>;
}

export type RemoteBrowserStreamStatus =
  | { kind: "live" }
  | { kind: "ended"; reason: string }
  | { kind: "error"; message: string };

export type BrowserStreamClient = Pick<DaemonClient, "observeBrowserStream" | "ackBrowserFrame">;

export interface RemoteBrowserStream {
  dispose(): void;
}

export function startBrowserStream(input: {
  client: BrowserStreamClient;
  browserId: string;
  viewer: BrowserStreamViewer;
  /** Puts the frame on screen; resolves once it is visible. */
  draw: (frame: RemoteBrowserFrame) => Promise<void> | void;
  onStatus: (status: RemoteBrowserStreamStatus) => void;
}): RemoteBrowserStream {
  const { client, browserId, draw, onStatus } = input;
  const abort = new AbortController();
  const queue: RemoteBrowserFrame[] = [];
  let drawing = false;
  let disposed = false;
  let live = false;
  const active = () => !disposed;

  async function pump(): Promise<void> {
    if (drawing) return;
    drawing = true;
    try {
      while (active()) {
        const frame = queue.shift();
        if (!frame) break;
        try {
          await draw(frame);
        } catch (error) {
          console.warn("[remote-browser] frame not drawn", { browserId, error });
        }
        if (!active()) break;
        client.ackBrowserFrame(browserId, frame.header.seq);
        if (!live) {
          live = true;
          onStatus({ kind: "live" });
        }
      }
    } finally {
      drawing = false;
    }
  }

  function receive(event: BrowserStreamEvent): void {
    if (disposed) return;
    queue.push({ header: event.header, bytes: event.image.slice() });
    void pump();
  }

  const subscription = client.observeBrowserStream(browserId, input.viewer, receive, {
    signal: abort.signal,
  });
  const unsubscribe = subscription.subscribe({
    snapshot: (payload) => {
      if (payload.error !== null) onStatus({ kind: "error", message: payload.error });
    },
    update: (message) => {
      if (message.type === "browser.stream.ended") {
        onStatus({ kind: "ended", reason: message.payload.reason });
      }
    },
    error: (error) => {
      onStatus({ kind: "error", message: error instanceof Error ? error.message : String(error) });
    },
  });

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      queue.length = 0;
      unsubscribe();
      abort.abort();
    },
  };
}
