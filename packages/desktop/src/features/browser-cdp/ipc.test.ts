// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests of the protocol door of a hosted webview: attach, send, the events to the host window, detach and an unknown tab refused.
import { afterEach, describe, expect, test, vi } from "vitest";
import {
  BROWSER_CDP_EVENT,
  clearBrowserCdpForwardersForTests,
  registerBrowserCdpIpc,
} from "./ipc.js";

type Handler = (event: unknown, ...args: unknown[]) => unknown;

class FakeIpc {
  public readonly handlers = new Map<string, Handler>();

  public handle(channel: string, listener: Handler): void {
    this.handlers.set(channel, listener);
  }

  public invoke(channel: string, sender: FakeHost, ...args: unknown[]): unknown {
    const handler = this.handlers.get(channel);
    if (!handler) throw new Error(`no handler for ${channel}`);
    return handler({ sender }, ...args);
  }
}

class FakeHost {
  public readonly sent: Array<{ channel: string; payload: unknown }> = [];
  public destroyed = false;

  public constructor(public readonly id: number) {}

  public isDestroyed(): boolean {
    return this.destroyed;
  }

  public send(channel: string, payload: unknown): void {
    this.sent.push({ channel, payload });
  }
}

class FakeDebugger {
  public attached = false;
  public readonly commands: Array<{ method: string; params?: Record<string, unknown> }> = [];
  private readonly listeners = new Map<string, Set<(...args: unknown[]) => void>>();

  public isAttached(): boolean {
    return this.attached;
  }

  public attach(): void {
    this.attached = true;
  }

  public detach(): void {
    this.attached = false;
  }

  public async sendCommand(method: string, params?: Record<string, unknown>): Promise<unknown> {
    this.commands.push({ method, ...(params ? { params } : {}) });
    return { ok: method };
  }

  public on(event: string, listener: (...args: unknown[]) => void): void {
    let listeners = this.listeners.get(event);
    if (!listeners) {
      listeners = new Set();
      this.listeners.set(event, listeners);
    }
    listeners.add(listener);
  }

  public removeListener(event: string, listener: (...args: unknown[]) => void): void {
    this.listeners.get(event)?.delete(listener);
  }

  public emit(event: string, ...args: unknown[]): void {
    for (const listener of Array.from(this.listeners.get(event) ?? [])) listener(...args);
  }

  public listenerCount(event: string): number {
    return this.listeners.get(event)?.size ?? 0;
  }
}

class FakeGuest {
  public readonly debugger = new FakeDebugger();
  public destroyed = false;
  private destroyedListeners: Array<() => void> = [];

  public constructor(public readonly id: number) {}

  public isDestroyed(): boolean {
    return this.destroyed;
  }

  public once(event: "destroyed", listener: () => void): void {
    expect(event).toBe("destroyed");
    this.destroyedListeners.push(listener);
  }

  public destroy(): void {
    this.destroyed = true;
    for (const listener of this.destroyedListeners.splice(0)) listener();
  }
}

function createHarness() {
  const ipc = new FakeIpc();
  const host = new FakeHost(1);
  const guest = new FakeGuest(7);
  const find = vi.fn((browserId: string, hostId: number) =>
    browserId === "tab-1" && hostId === 1 ? (guest as never) : null,
  );
  registerBrowserCdpIpc({ ipc, find });
  return { ipc, host, guest, find };
}

afterEach(() => {
  clearBrowserCdpForwardersForTests();
});

describe("browser cdp ipc", () => {
  test("attach opens the protocol once and forwards its events to the host window by browser id", async () => {
    const { ipc, host, guest } = createHarness();
    expect(await ipc.invoke("paseo:browser:cdp-attach", host, "tab-1")).toBe(true);
    expect(guest.debugger.attached).toBe(true);
    expect(await ipc.invoke("paseo:browser:cdp-attach", host, "tab-1")).toBe(true);
    expect(guest.debugger.listenerCount("message")).toBe(1);

    guest.debugger.emit("message", {}, "Page.screencastFrame", { data: "AAAA" });
    expect(host.sent).toEqual([
      {
        channel: BROWSER_CDP_EVENT,
        payload: { browserId: "tab-1", method: "Page.screencastFrame", params: { data: "AAAA" } },
      },
    ]);
  });

  test("send attaches when needed and returns the protocol's answer", async () => {
    const { ipc, host, guest } = createHarness();
    const answer = await ipc.invoke("paseo:browser:cdp-send", host, "tab-1", "Page.enable", {
      a: 1,
    });
    expect(answer).toEqual({ ok: "Page.enable" });
    expect(guest.debugger.commands).toEqual([{ method: "Page.enable", params: { a: 1 } }]);
    expect(guest.debugger.attached).toBe(true);
    await expect(ipc.invoke("paseo:browser:cdp-send", host, "tab-1", "")).rejects.toThrow(
      "A protocol method is required",
    );
  });

  test("a tab the window does not host is refused", async () => {
    const { ipc, host } = createHarness();
    expect(() => ipc.invoke("paseo:browser:cdp-attach", host, "tab-9")).toThrow(
      "Browser tab tab-9 is not registered in this window",
    );
    expect(await ipc.invoke("paseo:browser:cdp-detach", host, "tab-9")).toBe(false);
  });

  test("detach stops the events; a destroyed guest stops them too", async () => {
    const { ipc, host, guest } = createHarness();
    await ipc.invoke("paseo:browser:cdp-attach", host, "tab-1");
    expect(await ipc.invoke("paseo:browser:cdp-detach", host, "tab-1")).toBe(true);
    expect(guest.debugger.listenerCount("message")).toBe(0);
    guest.debugger.emit("message", {}, "Page.loadEventFired", {});
    expect(host.sent).toEqual([]);

    await ipc.invoke("paseo:browser:cdp-attach", host, "tab-1");
    guest.destroy();
    expect(guest.debugger.listenerCount("message")).toBe(0);
  });

  test("the protocol detaching under the page is told to the host window", async () => {
    const { ipc, host, guest } = createHarness();
    await ipc.invoke("paseo:browser:cdp-attach", host, "tab-1");
    guest.debugger.emit("detach");
    expect(host.sent).toEqual([
      {
        channel: BROWSER_CDP_EVENT,
        payload: { browserId: "tab-1", method: "Inspector.detached", params: {} },
      },
    ]);
    expect(guest.debugger.listenerCount("message")).toBe(0);
  });
});
