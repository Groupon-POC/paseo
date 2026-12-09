// Added for Groupon Desk (fork of Paseo, Apache-2.0): a daemon gets a deadline to answer, and silence past it is not an error.
import { afterEach, describe, expect, it, vi } from "vitest";
import { awaitDaemonAnswer } from "./daemon-answer";

afterEach(() => {
  vi.useRealTimers();
});

describe("awaitDaemonAnswer", () => {
  it("returns the daemon's answer when it comes within the deadline", async () => {
    await expect(awaitDaemonAnswer(Promise.resolve({ ok: true }), 1_000)).resolves.toEqual({
      kind: "answered",
      value: { ok: true },
    });
  });

  it("is silent when the daemon does not answer within the deadline", async () => {
    vi.useFakeTimers();
    const answer = awaitDaemonAnswer(new Promise<never>(() => {}), 15_000);
    await vi.advanceTimersByTimeAsync(15_000);
    await expect(answer).resolves.toEqual({ kind: "silent" });
  });

  it("rethrows an error that comes within the deadline", async () => {
    await expect(awaitDaemonAnswer(Promise.reject(new Error("refused")), 1_000)).rejects.toThrow(
      "refused",
    );
  });

  it("leaves no unhandled rejection when the error comes after the deadline", async () => {
    vi.useFakeTimers();
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    let reject: (error: Error) => void = () => {};
    const request = new Promise<never>((_, rejectRequest) => {
      reject = rejectRequest;
    });
    const answer = awaitDaemonAnswer(request, 100);
    await vi.advanceTimersByTimeAsync(100);
    await expect(answer).resolves.toEqual({ kind: "silent" });
    reject(new Error("too late"));
    await vi.advanceTimersByTimeAsync(0);
    await Promise.resolve();
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });
});
