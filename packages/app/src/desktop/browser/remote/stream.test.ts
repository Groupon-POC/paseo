// Added for Groupon Desk (fork of Paseo, Apache-2.0): a frame is acknowledged only after it is drawn, in order, and never after the viewer left.
import type { BrowserStreamEvent } from "@getpaseo/client/internal/daemon-client";
import type { SubscriptionObserver } from "@getpaseo/client";
import type { SessionOutboundMessage } from "@getpaseo/protocol/messages";
import { describe, expect, it } from "vitest";
import { type BrowserStreamClient, type RemoteBrowserFrame, startBrowserStream } from "./stream";

type StreamPayload = Awaited<ReturnType<BrowserStreamClient["observeBrowserStream"]>["ready"]>;

function createFakeClient() {
  const acks: Array<{ browserId: string; seq: number }> = [];
  const observers = new Set<SubscriptionObserver<StreamPayload>>();
  let receive: ((event: BrowserStreamEvent) => void) | null = null;
  let released = false;
  const client: BrowserStreamClient = {
    ackBrowserFrame(browserId, seq) {
      acks.push({ browserId, seq });
    },
    observeBrowserStream(browserId, _viewer, onFrame, options) {
      receive = onFrame;
      options?.signal?.addEventListener("abort", () => {
        released = true;
      });
      return {
        subscriptionId: "stream-1",
        ready: Promise.resolve({
          browserId,
          slot: 1,
          error: null,
          requestId: "r",
          subscriptionId: "stream-1",
        }),
        subscribe(observer) {
          observers.add(observer);
          return () => observers.delete(observer);
        },
        release: async () => {
          released = true;
        },
      };
    },
  };
  return {
    client,
    acks,
    frame(seq: number) {
      receive?.({
        browserId: "browser-1",
        subscriptionId: "stream-1",
        header: {
          seq,
          width: 800,
          height: 600,
          deviceWidth: 800,
          deviceHeight: 600,
          deviceScaleFactor: 1,
          format: "jpeg",
        },
        image: new Uint8Array([seq, 1, 2]),
      });
    },
    push(message: SessionOutboundMessage) {
      for (const observer of observers) observer.update(message);
    },
    fail(error: unknown) {
      for (const observer of observers) observer.error?.(error);
    },
    get released() {
      return released;
    },
  };
}

function deferredDraw() {
  const drawn: RemoteBrowserFrame[] = [];
  const resolvers: Array<() => void> = [];
  return {
    drawn,
    draw(frame: RemoteBrowserFrame) {
      drawn.push(frame);
      return new Promise<void>((resolve) => resolvers.push(resolve));
    },
    finish() {
      resolvers.shift()?.();
      return new Promise<void>((resolve) => setTimeout(resolve, 0));
    },
  };
}

const viewer = { width: 800, height: 600 };

describe("startBrowserStream", () => {
  it("draws a frame, then acknowledges that frame's sequence number", async () => {
    const fake = createFakeClient();
    const screen = deferredDraw();
    const statuses: unknown[] = [];
    startBrowserStream({
      client: fake.client,
      browserId: "browser-1",
      viewer,
      draw: screen.draw,
      onStatus: (status) => statuses.push(status),
    });

    fake.frame(7);
    expect(screen.drawn).toHaveLength(1);
    expect(screen.drawn[0].header.seq).toBe(7);
    expect(fake.acks).toEqual([]);

    await screen.finish();
    expect(fake.acks).toEqual([{ browserId: "browser-1", seq: 7 }]);
    expect(statuses).toEqual([{ kind: "live" }]);
  });

  it("keeps the viewer's own copy of the bytes", () => {
    const fake = createFakeClient();
    const screen = deferredDraw();
    startBrowserStream({
      client: fake.client,
      browserId: "browser-1",
      viewer,
      draw: screen.draw,
      onStatus: () => {},
    });
    fake.frame(1);
    expect(Array.from(screen.drawn[0].bytes)).toEqual([1, 1, 2]);
  });

  it("draws and acknowledges a frame that arrived during the previous draw, in order", async () => {
    const fake = createFakeClient();
    const screen = deferredDraw();
    startBrowserStream({
      client: fake.client,
      browserId: "browser-1",
      viewer,
      draw: screen.draw,
      onStatus: () => {},
    });

    fake.frame(1);
    fake.frame(2);
    expect(screen.drawn.map((frame) => frame.header.seq)).toEqual([1]);

    await screen.finish();
    expect(fake.acks.map((ack) => ack.seq)).toEqual([1]);
    expect(screen.drawn.map((frame) => frame.header.seq)).toEqual([1, 2]);

    await screen.finish();
    expect(fake.acks.map((ack) => ack.seq)).toEqual([1, 2]);
  });

  it("acknowledges nothing after the viewer left, and releases the subscription", async () => {
    const fake = createFakeClient();
    const screen = deferredDraw();
    const stream = startBrowserStream({
      client: fake.client,
      browserId: "browser-1",
      viewer,
      draw: screen.draw,
      onStatus: () => {},
    });

    fake.frame(1);
    stream.dispose();
    await screen.finish();
    fake.frame(2);

    expect(fake.acks).toEqual([]);
    expect(screen.drawn).toHaveLength(1);
    expect(fake.released).toBe(true);
  });

  it("reports the stream's end and a failed subscription", () => {
    const fake = createFakeClient();
    const statuses: unknown[] = [];
    startBrowserStream({
      client: fake.client,
      browserId: "browser-1",
      viewer,
      draw: () => {},
      onStatus: (status) => statuses.push(status),
    });

    fake.push({
      type: "browser.stream.ended",
      payload: { browserId: "browser-1", reason: "closed" },
    });
    fake.fail(new Error("no slot"));

    expect(statuses).toEqual([
      { kind: "ended", reason: "closed" },
      { kind: "error", message: "no slot" },
    ]);
  });
});
