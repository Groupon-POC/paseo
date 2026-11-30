// Added for Groupon Desk (fork of Paseo, Apache-2.0): what the remote pane asks of its interactive surface, the same on the web (and Electron) and on a phone.
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import type { RemoteBrowserStreamStatus } from "./stream";

export type RemoteBrowserSurfaceClient = Pick<
  DaemonClient,
  "observeBrowserStream" | "ackBrowserFrame" | "sendBrowserInput"
>;

export type RemoteBrowserSurfaceStatus = RemoteBrowserStreamStatus | { kind: "connecting" };

export interface RemoteBrowserSurfaceProps {
  client: RemoteBrowserSurfaceClient | null;
  browserId: string;
  /** The stream runs only while the computer is connected and the pane is on screen. */
  isActive: boolean;
  onStatus: (status: RemoteBrowserSurfaceStatus) => void;
  onFocusPane?: () => void;
  /** Control or Meta with L on the page: the pane opens its URL field. */
  onUrlFieldShortcut: () => void;
  testID?: string;
}

/** How long a resized viewer waits before telling the daemon its new size. */
export const VIEWER_SIZE_DEBOUNCE_MS = 150;

/** The JPEG quality a viewer asks for; the daemon may answer with less. */
export const VIEWER_JPEG_QUALITY = 70;
