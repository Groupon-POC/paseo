// Added for Groupon Desk (fork of Paseo, Apache-2.0): the Chrome DevTools Protocol of a workspace browser webview, opened to the window's renderer so the daemon can drive a page the window hosts.
import { ipcMain } from "electron";
import { getPaseoBrowserWebContentsForHostWindow } from "../browser-webviews/index.js";

export const BROWSER_CDP_EVENT = "paseo:event:browser-cdp";

interface IpcHandlerRegistry {
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void;
}

interface CdpDebugger {
  isAttached(): boolean;
  attach(protocolVersion?: string): void;
  detach(): void;
  sendCommand(command: string, params?: Record<string, unknown>): Promise<unknown>;
  on(
    event: "message",
    listener: (event: unknown, method: string, params?: Record<string, unknown>) => void,
  ): void;
  on(event: "detach", listener: () => void): void;
  removeListener(event: "message" | "detach", listener: (...args: never[]) => void): void;
}

interface GuestWebContents {
  readonly id: number;
  readonly debugger: CdpDebugger;
  isDestroyed(): boolean;
  once(event: "destroyed", listener: () => void): void;
}

interface HostWebContents {
  readonly id: number;
  isDestroyed(): boolean;
  send(channel: string, payload: unknown): void;
}

interface Forwarder {
  browserId: string;
  host: HostWebContents;
  guest: GuestWebContents;
  onMessage: (event: unknown, method: string, params?: Record<string, unknown>) => void;
  onDetach: () => void;
}

const forwardersByGuestId = new Map<number, Forwarder>();

function findGuest(
  browserId: unknown,
  host: HostWebContents,
  find: typeof getPaseoBrowserWebContentsForHostWindow,
): GuestWebContents {
  if (typeof browserId !== "string" || browserId.trim().length === 0) {
    throw new Error("A browser id is required");
  }
  const guest = find(browserId, host.id) as unknown as GuestWebContents | null;
  if (!guest || guest.isDestroyed()) {
    throw new Error(`Browser tab ${browserId} is not registered in this window`);
  }
  return guest;
}

function stopForwarding(guestId: number): void {
  const forwarder = forwardersByGuestId.get(guestId);
  if (!forwarder) return;
  forwardersByGuestId.delete(guestId);
  try {
    forwarder.guest.debugger.removeListener("message", forwarder.onMessage as never);
    forwarder.guest.debugger.removeListener("detach", forwarder.onDetach as never);
  } catch {
    // A destroyed guest has no debugger left to listen on.
  }
}

/** Every protocol event of the guest goes to the window that hosts it, named by its browser id. */
function startForwarding(browserId: string, host: HostWebContents, guest: GuestWebContents): void {
  if (forwardersByGuestId.has(guest.id)) return;
  const forwarder: Forwarder = {
    browserId,
    host,
    guest,
    onMessage: (_event, method, params) => {
      if (host.isDestroyed()) {
        stopForwarding(guest.id);
        return;
      }
      host.send(BROWSER_CDP_EVENT, { browserId, method, params: params ?? {} });
    },
    onDetach: () => {
      stopForwarding(guest.id);
      if (!host.isDestroyed()) {
        host.send(BROWSER_CDP_EVENT, { browserId, method: "Inspector.detached", params: {} });
      }
    },
  };
  forwardersByGuestId.set(guest.id, forwarder);
  guest.debugger.on("message", forwarder.onMessage);
  guest.debugger.on("detach", forwarder.onDetach);
  guest.once("destroyed", () => stopForwarding(guest.id));
}

export function registerBrowserCdpIpc(options?: {
  ipc?: IpcHandlerRegistry;
  find?: typeof getPaseoBrowserWebContentsForHostWindow;
}): void {
  const ipc = options?.ipc ?? ipcMain;
  const find = options?.find ?? getPaseoBrowserWebContentsForHostWindow;

  ipc.handle("paseo:browser:cdp-attach", (event, browserId: unknown) => {
    const host = (event as { sender: HostWebContents }).sender;
    const guest = findGuest(browserId, host, find);
    if (!guest.debugger.isAttached()) guest.debugger.attach("1.3");
    startForwarding(browserId as string, host, guest);
    return true;
  });

  ipc.handle(
    "paseo:browser:cdp-send",
    async (event, browserId: unknown, method: unknown, params: unknown) => {
      const host = (event as { sender: HostWebContents }).sender;
      const guest = findGuest(browserId, host, find);
      if (typeof method !== "string" || method.length === 0) {
        throw new Error("A protocol method is required");
      }
      if (!guest.debugger.isAttached()) guest.debugger.attach("1.3");
      startForwarding(browserId as string, host, guest);
      const commandParams =
        params && typeof params === "object" && !Array.isArray(params)
          ? (params as Record<string, unknown>)
          : {};
      return guest.debugger.sendCommand(method, commandParams);
    },
  );

  ipc.handle("paseo:browser:cdp-detach", (event, browserId: unknown) => {
    const host = (event as { sender: HostWebContents }).sender;
    let guest: GuestWebContents;
    try {
      guest = findGuest(browserId, host, find);
    } catch {
      return false;
    }
    stopForwarding(guest.id);
    return true;
  });
}

/** Tests only. */
export function clearBrowserCdpForwardersForTests(): void {
  for (const guestId of Array.from(forwardersByGuestId.keys())) stopForwarding(guestId);
}
