// Added for Groupon Desk (fork of Paseo, Apache-2.0): the hub's push socket.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HUB_PUSH_STABLE_MS,
  HubPush,
  hubPushChange,
  hubPushQueryKeys,
  type HubPushEvent,
  type HubPushSocket,
} from "./hub-push";

/** The server's end of one socket: what the client opened, and frames pushed down. */
class FakeSocket implements HubPushSocket {
  readonly #message: ((event: { data: unknown }) => void)[] = [];
  readonly #close: ((event: { code: number }) => void)[] = [];
  closedBy: number | null = null;

  constructor(
    readonly url: string,
    readonly protocols: string[],
  ) {}

  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(type: "close", listener: (event: { code: number }) => void): void;
  addEventListener(
    type: "message" | "close",
    listener: ((event: { data: unknown }) => void) | ((event: { code: number }) => void),
  ): void {
    if (type === "message") this.#message.push(listener as (event: { data: unknown }) => void);
    else this.#close.push(listener as (event: { code: number }) => void);
  }

  close(code?: number): void {
    this.closedBy = code ?? 1000;
  }

  send(message: object): void {
    for (const listener of this.#message) listener({ data: JSON.stringify(message) });
  }

  ready(): void {
    this.send({ type: "ready", room: "push:user-1", replayed: 0 });
  }

  serverClose(code: number): void {
    for (const listener of this.#close) listener({ code });
  }
}

const deskWork = (data: object) => ({ type: "DESK_WORK", timestamp: 1, data });

function harness(tickets: string[] = ["v1.aaa.bbb", "v1.ccc.ddd", "v1.eee.fff", "v1.ggg.hhh"]) {
  const sockets: FakeSocket[] = [];
  const events: HubPushEvent[] = [];
  const lines: string[] = [];
  let next = 0;
  const push = new HubPush({
    realtimeUrl: "wss://ws.grpn.site/",
    ticket: async () => {
      const ticket = tickets[next++];
      if (ticket === undefined) throw new Error("no ticket");
      return ticket;
    },
    open: (url, protocols) => {
      const socket = new FakeSocket(url, protocols);
      sockets.push(socket);
      return socket;
    },
    onEvent: (event) => events.push(event),
    log: (line) => lines.push(line),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    random: () => 0.5,
  });
  const latest = () => {
    const socket = sockets.at(-1);
    if (!socket) throw new Error("no socket opened");
    return socket;
  };
  return { push, sockets, events, lines, latest };
}

describe("HubPush", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("opens the push socket with Core's ticket on the subprotocol, never in the address", async () => {
    const { push, latest } = harness();

    push.start();
    await vi.advanceTimersByTimeAsync(0);

    expect(latest().url).toBe("wss://ws.grpn.site/push/v1");
    expect(latest().protocols).toEqual(["grpn-ws.v1", "ticket.v1.aaa.bbb"]);
    push.stop();
  });

  it("hands on each Desk change the hub pushes, and nothing on the first ready", async () => {
    const { push, events, latest } = harness();
    push.start();
    await vi.advanceTimersByTimeAsync(0);

    latest().ready();
    latest().send({
      type: "frame",
      id: "f1",
      frame: deskWork({ change: "presence", machine: "mac-a", workspaceId: "ws-1" }),
    });
    latest().send({ type: "frame", id: "f2", frame: { type: "NOTIFICATION", data: {} } });
    latest().send({
      type: "frame",
      id: "f3",
      frame: { type: "DESK_RELAY", data: { change: "machines", machine: "mac-b" } },
    });

    expect(events).toEqual([
      {
        kind: "change",
        type: "DESK_WORK",
        change: "presence",
        workspaceId: "ws-1",
        chatId: null,
        machine: "mac-a",
      },
      {
        kind: "change",
        type: "DESK_RELAY",
        change: "machines",
        workspaceId: null,
        chatId: null,
        machine: "mac-b",
      },
    ]);
    push.stop();
  });

  it("comes back after a drop with a new ticket and the last frame's id, and reads everything once again", async () => {
    const { push, events, latest, sockets } = harness();
    push.start();
    await vi.advanceTimersByTimeAsync(0);
    latest().ready();
    latest().send({
      type: "frame",
      id: "f/7",
      frame: deskWork({ change: "chat", machine: "mac-a" }),
    });
    events.length = 0;

    latest().serverClose(1006);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sockets).toHaveLength(2);
    expect(latest().url).toBe("wss://ws.grpn.site/push/v1?after=f%2F7");
    expect(latest().protocols).toEqual(["grpn-ws.v1", "ticket.v1.ccc.ddd"]);
    latest().ready();

    expect(events).toEqual([{ kind: "resync" }]);
    push.stop();
  });

  it("reads everything again when the server lost frames it cannot replay", async () => {
    const { push, events, latest } = harness();
    push.start();
    await vi.advanceTimersByTimeAsync(0);

    latest().send({ type: "gap", room: "push:user-1" });

    expect(events).toEqual([{ kind: "resync" }]);
    push.stop();
  });

  it("comes back at once when the server restarts (1012), and waits the back-off after any other drop", async () => {
    const { push, latest, sockets } = harness();
    push.start();
    await vi.advanceTimersByTimeAsync(0);
    latest().ready();

    latest().serverClose(1012);
    await vi.advanceTimersByTimeAsync(0);
    expect(sockets).toHaveLength(2);

    latest().serverClose(1006);
    await vi.advanceTimersByTimeAsync(0);
    expect(sockets).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sockets).toHaveLength(3);
    push.stop();
  });

  it("starts the back-off over after a connection that stayed up", async () => {
    let now = 0;
    const sockets: FakeSocket[] = [];
    const push = new HubPush({
      realtimeUrl: "wss://ws.grpn.site",
      ticket: async () => "v1.aaa.bbb",
      open: (url, protocols) => {
        const socket = new FakeSocket(url, protocols);
        sockets.push(socket);
        return socket;
      },
      onEvent: () => {},
      log: () => {},
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      random: () => 0.999,
      now: () => now,
    });
    push.start();
    await vi.advanceTimersByTimeAsync(0);
    for (let drop = 0; drop < 3; drop++) {
      sockets.at(-1)?.serverClose(1006);
      await vi.advanceTimersByTimeAsync(10_000);
    }
    const opened = sockets.length;
    sockets.at(-1)?.ready();
    now += HUB_PUSH_STABLE_MS;

    sockets.at(-1)?.serverClose(1006);
    await vi.advanceTimersByTimeAsync(1_000);

    expect(sockets).toHaveLength(opened + 1);
    push.stop();
  });

  it("stays closed after the server could not read the handshake (4400), and says so", async () => {
    const { push, latest, sockets, lines } = harness();
    push.start();
    await vi.advanceTimersByTimeAsync(0);

    latest().serverClose(4400);
    await vi.advanceTimersByTimeAsync(10 * 60_000);

    expect(sockets).toHaveLength(1);
    expect(lines.join("\n")).toContain("4400");
    push.stop();
  });

  it("asks Core for a ticket again after the back-off when it gave none, and never offers one that is no token", async () => {
    const { push, sockets, lines } = harness(["bad ticket", "v1.ok.ok"]);
    push.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(sockets).toHaveLength(0);
    expect(lines.join("\n")).not.toContain("bad ticket");

    await vi.advanceTimersByTimeAsync(1_000);

    expect(sockets).toHaveLength(1);
    expect(sockets[0]?.protocols).toEqual(["grpn-ws.v1", "ticket.v1.ok.ok"]);
    push.stop();
  });

  it("closes the socket and opens no other once stopped", async () => {
    const { push, latest, sockets } = harness();
    push.start();
    await vi.advanceTimersByTimeAsync(0);
    const socket = latest();

    push.stop();
    socket.serverClose(1006);
    await vi.advanceTimersByTimeAsync(10 * 60_000);

    expect(socket.closedBy).toBe(1000);
    expect(sockets).toHaveLength(1);
  });

  it("keeps the socket when a listener throws", async () => {
    const sockets: FakeSocket[] = [];
    const lines: string[] = [];
    const push = new HubPush({
      realtimeUrl: "wss://ws.grpn.site",
      ticket: async () => "v1.aaa.bbb",
      open: (url, protocols) => {
        const socket = new FakeSocket(url, protocols);
        sockets.push(socket);
        return socket;
      },
      onEvent: () => {
        throw new Error("screen gone");
      },
      log: (line) => lines.push(line),
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    });
    push.start();
    await vi.advanceTimersByTimeAsync(0);

    sockets[0]?.send({ type: "gap", room: "push:user-1" });

    expect(sockets[0]?.closedBy).toBeNull();
    expect(lines.join("\n")).toContain("screen gone");
    push.stop();
  });
});

describe("hubPushChange", () => {
  it.each([
    ["a frame of another kind", { type: "NOTIFICATION", data: { change: "x" } }],
    ["a frame with no data", { type: "DESK_WORK" }],
    ["a frame with no change", { type: "DESK_WORK", data: { machine: "mac-a" } }],
    ["no object", "DESK_WORK"],
  ])("ignores %s", (_name, frame) => {
    expect(hubPushChange(frame)).toBeNull();
  });
});

describe("hubPushQueryKeys", () => {
  const change = (
    type: "DESK_WORK" | "DESK_RELAY",
    name: string,
    workspaceId: string | null = null,
  ) =>
    ({ kind: "change", type, change: name, workspaceId, chatId: null, machine: "mac-a" }) as const;

  it.each([
    ["a new repository", change("DESK_WORK", "repositories"), [["groupon-hub-checkouts"]]],
    ["a checkouts report", change("DESK_WORK", "checkouts"), [["groupon-hub-checkouts"]]],
    ["a workspace row", change("DESK_WORK", "workspace", "ws-1"), [["groupon-hub-overview"]]],
    ["somebody coming in", change("DESK_WORK", "presence", "ws-1"), [["groupon-presence", "ws-1"]]],
    ["a share", change("DESK_WORK", "shares", "ws-1"), [["groupon-presence", "ws-1"]]],
    ["a Mac's daemon coming or going", change("DESK_RELAY", "machines"), [["groupon-presence"]]],
    ["a typing chunk", change("DESK_WORK", "delta", "ws-1"), []],
    ["a command", change("DESK_WORK", "command"), []],
    ["a relayed subscription", change("DESK_RELAY", "usage"), []],
  ])("makes stale what %s changes", (_name, event, keys) => {
    expect(hubPushQueryKeys(event)).toEqual(keys);
  });

  it("makes every read stale on a resync", () => {
    expect(hubPushQueryKeys({ kind: "resync" })).toEqual([
      ["groupon-hub-overview"],
      ["groupon-hub-checkouts"],
      ["groupon-presence"],
    ]);
  });
});
