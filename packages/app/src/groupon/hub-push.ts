// Added for Groupon Desk (fork of Paseo, Apache-2.0): the hub's push socket, so the window reads Core on a change instead of on a timer.

/**
 * The person's push socket on Groupon's realtime server (`/push/v1`, channel `push`; monorepo
 * `apps/backend-realtime-ts`, wire contract `packages/desk-relay/src/realtime-contract.ts`). Core
 * publishes a frame there for every stored change of the person's Desk rows: `DESK_WORK` (a
 * repository, checkout, workspace, chat, message, command, share, somebody coming into a
 * workspace, the vault) and `DESK_RELAY` (`machines`: the list of Macs, a daemon that came or
 * went). A frame names what changed, never the data, so the window reads that one thing again
 * (Tomas Zaruba's decision of 2026-11-30: push on change instead of polling).
 *
 * Responsibilities:
 * - `HubPush`: open the socket with a fresh ticket from Core for every connect
 *   (`POST /communication/websocket/ticket`, 60 s and single use), offered as the subprotocol
 *   `ticket.<ticket>` beside `grpn-ws.v1`; read the server's envelope (`ready`, `gap`, `frame`)
 * - Remember the last frame's id and reconnect with `?after=<id>`, so the server replays what came
 *   in between (its two minutes); a `gap`, or a `ready` on any connection but the first, is a
 *   `resync`: whatever the window shows is read once again
 * - Reconnect after every close: at once after the server's restart (1012), else after the shared
 *   back-off (`core-backoff.ts`), which a connection that stayed up `HUB_PUSH_STABLE_MS` starts
 *   over; a malformed handshake (4400) is this app's bug and stops the socket
 * - `hubPushChange`: a frame narrowed to what the window acts on
 * - `hubPushQueryKeys`: which react-query reads of Core a change makes stale (the overview's
 *   workspaces, the repositories and checkouts, a workspace's presence); a `resync` all of them
 *
 * Constraints:
 * - No timer reads Core: the socket is the path, and a connection that comes back reads once
 * - The ticket rides the subprotocol only, never the URL or a log line; a ticket that is not a
 *   plain token is never offered
 * - No keepalive frame: the server pings every socket every 30 s, and every runtime answers
 * - A listener that throws never breaks the socket
 */

import { Backoff, type BackoffClock } from "./core-backoff";

/** The realtime server's push socket (`REALTIME_PUSH_PATH`). */
export const HUB_PUSH_PATH = "/push/v1";
/** Core's endpoint that signs a push socket's ticket. */
export const HUB_PUSH_TICKET_PATH = "/communication/websocket/ticket";
/** The subprotocol the server echoes (`REALTIME_SUBPROTOCOL`). */
const SUBPROTOCOL = "grpn-ws.v1";
const TICKET_PREFIX = "ticket.";
/** A ticket as core-lib signs it (`v1.<payload>.<signature>`, base64url): a subprotocol token. */
const TICKET_PATTERN = /^[A-Za-z0-9._~-]+$/;
/** The server's restart: the next pod already serves, so come back at once. */
const CLOSE_RESTARTING = 1012;
/** A handshake the server could not read: this app's bug, never fixed by asking again. */
const CLOSE_MALFORMED = 4400;
/** How long a connection must stay up for its back-off to start over. */
export const HUB_PUSH_STABLE_MS = 30_000;

/** What the window acts on: one change Core announced, or "read everything again". */
export type HubPushEvent =
  | {
      kind: "change";
      type: "DESK_WORK" | "DESK_RELAY";
      change: string;
      workspaceId: string | null;
      chatId: string | null;
      machine: string | null;
    }
  | { kind: "resync" };

export type HubPushChange = Extract<HubPushEvent, { kind: "change" }>;

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
interface JsonObject {
  [key: string]: Json;
}

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: Json | undefined): string | null => (typeof value === "string" ? value : null);

/** A pushed frame as the window acts on it; null for one of another kind (a notification, an echo). */
export function hubPushChange(frame: Json): HubPushChange | null {
  if (!isObject(frame)) return null;
  const type = frame.type;
  if (type !== "DESK_WORK" && type !== "DESK_RELAY") return null;
  const data = frame.data;
  if (!isObject(data)) return null;
  const change = text(data.change);
  if (change === null) return null;
  return {
    kind: "change",
    type,
    change,
    workspaceId: text(data.workspaceId),
    chatId: text(data.chatId),
    machine: text(data.machine),
  };
}

/** The react-query reads of Core this event makes stale, by key prefix. */
export function hubPushQueryKeys(event: HubPushEvent): (readonly string[])[] {
  if (event.kind === "resync") {
    return [["groupon-hub-overview"], ["groupon-hub-checkouts"], ["groupon-presence"]];
  }
  if (event.type === "DESK_RELAY") {
    // A Mac's daemon came or went: each workspace's presence names whether its Mac is connected.
    return event.change === "machines" ? [["groupon-presence"]] : [];
  }
  switch (event.change) {
    case "repositories":
    case "checkouts":
      return [["groupon-hub-checkouts"]];
    case "workspace":
      return [["groupon-hub-overview"]];
    case "presence":
    case "shares":
      return event.workspaceId === null
        ? [["groupon-presence"]]
        : [["groupon-presence", event.workspaceId]];
    default:
      return [];
  }
}

/** The socket as this module uses it: the browser's `WebSocket`, or a test double. */
export interface HubPushSocket {
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(type: "close", listener: (event: { code: number }) => void): void;
  close(code?: number): void;
}

export interface HubPushDeps extends BackoffClock {
  /** The realtime server's base address (`wss://ws.livingsocial.com`). */
  realtimeUrl: string;
  /** A fresh ticket from the signed-in person's Core, for one socket. */
  ticket(): Promise<string>;
  open(url: string, protocols: string[]): HubPushSocket;
  onEvent(event: HubPushEvent): void;
  log(line: string): void;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

/** One push socket, reconnected until `stop()`. */
export class HubPush {
  readonly #deps: HubPushDeps;
  readonly #backoff: Backoff;
  #socket: HubPushSocket | null = null;
  #timer: unknown = null;
  #stopped = false;
  #lastId: string | null = null;
  /** A connection has been live before: the next `ready` is a reconnect, and reads again. */
  #wasLive = false;
  #liveSince: number | null = null;

  constructor(deps: HubPushDeps) {
    this.#deps = deps;
    this.#backoff = new Backoff({
      ...(deps.now ? { now: deps.now } : {}),
      ...(deps.random ? { random: deps.random } : {}),
    });
  }

  start(): void {
    this.#stopped = false;
    void this.#connect();
  }

  stop(): void {
    this.#stopped = true;
    if (this.#timer !== null) this.#deps.clearTimer(this.#timer);
    this.#timer = null;
    const socket = this.#socket;
    this.#socket = null;
    // Its close event finds the socket no longer current and opens no other.
    socket?.close(1000);
  }

  #now(): number {
    return this.#deps.now ? this.#deps.now() : Date.now();
  }

  #schedule(ms: number): void {
    if (this.#stopped) return;
    this.#timer = this.#deps.setTimer(() => {
      this.#timer = null;
      void this.#connect();
    }, ms);
  }

  async #connect(): Promise<void> {
    if (this.#stopped || this.#socket) return;
    let ticket: string;
    try {
      ticket = await this.#deps.ticket();
    } catch {
      this.#schedule(this.#backoff.fail());
      return;
    }
    if (this.#stopped || this.#socket) return;
    if (!TICKET_PATTERN.test(ticket)) {
      this.#deps.log("hub push: Core answered a ticket that is no token; not offered");
      this.#schedule(this.#backoff.fail());
      return;
    }
    const after = this.#lastId === null ? "" : `?after=${encodeURIComponent(this.#lastId)}`;
    const url = `${this.#deps.realtimeUrl.replace(/\/+$/, "")}${HUB_PUSH_PATH}${after}`;
    let socket: HubPushSocket;
    try {
      socket = this.#deps.open(url, [SUBPROTOCOL, `${TICKET_PREFIX}${ticket}`]);
    } catch {
      this.#schedule(this.#backoff.fail());
      return;
    }
    this.#socket = socket;
    socket.addEventListener("message", (event) => this.#message(event.data));
    socket.addEventListener("close", (event) => this.#closed(socket, event.code));
  }

  #message(data: unknown): void {
    if (typeof data !== "string") return;
    let parsed: Json;
    try {
      parsed = JSON.parse(data) as Json;
    } catch {
      return;
    }
    if (!isObject(parsed)) return;
    if (parsed.type === "ready" || parsed.type === "gap") {
      const reread = parsed.type === "gap" || this.#wasLive;
      this.#wasLive = true;
      this.#liveSince = this.#now();
      if (reread) this.#emit({ kind: "resync" });
      return;
    }
    if (parsed.type !== "frame") return;
    const id = text(parsed.id);
    if (id !== null) this.#lastId = id;
    const change = parsed.frame === undefined ? null : hubPushChange(parsed.frame);
    if (change) this.#emit(change);
  }

  #emit(event: HubPushEvent): void {
    try {
      this.#deps.onEvent(event);
    } catch (error) {
      this.#deps.log(
        `hub push: a listener failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  #closed(socket: HubPushSocket, code: number): void {
    if (this.#socket !== socket) return;
    this.#socket = null;
    if (this.#stopped) return;
    const lived = this.#liveSince === null ? 0 : this.#now() - this.#liveSince;
    this.#liveSince = null;
    if (code === CLOSE_MALFORMED) {
      this.#deps.log(
        "hub push: the server could not read this app's handshake (4400); the socket stays closed",
      );
      this.#stopped = true;
      return;
    }
    if (code === CLOSE_RESTARTING || lived >= HUB_PUSH_STABLE_MS) this.#backoff.succeed();
    if (code === CLOSE_RESTARTING) {
      this.#schedule(0);
      return;
    }
    this.#schedule(this.#backoff.fail());
  }
}
