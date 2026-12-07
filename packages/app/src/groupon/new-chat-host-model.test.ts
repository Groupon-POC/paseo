// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests for the Mac a chat with no project starts on.

/**
 * Covers: groupon/new-chat-host-model.ts
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import type { HostRuntimeConnectionStatus } from "@/runtime/host-runtime";
import {
  MacSlowError,
  newChatServerId,
  newChatServerIds,
  startOnFirstAnsweringMac,
  withinDeadline,
} from "./new-chat-host-model";

const statuses = (entries: Record<string, HostRuntimeConnectionStatus>) =>
  new Map(Object.entries(entries));

describe("newChatServerId", () => {
  it("takes the Mac in use when it is online", () => {
    expect(newChatServerId("b", ["a", "b"], statuses({ a: "online", b: "online" }))).toBe("b");
  });

  it("skips the Mac in use when it is offline and another is online", () => {
    expect(
      newChatServerId("remote", ["remote", "mac"], statuses({ remote: "offline", mac: "online" })),
    ).toBe("mac");
  });

  it("skips an offline first Mac when no Mac is in use", () => {
    expect(
      newChatServerId(null, ["remote", "mac"], statuses({ remote: "error", mac: "online" })),
    ).toBe("mac");
  });

  it("keeps the Mac in use when none is online", () => {
    expect(newChatServerId("b", ["a", "b"], statuses({ a: "connecting", b: "offline" }))).toBe("b");
  });

  it("is empty when there is no Mac", () => {
    expect(newChatServerId(null, [], statuses({}))).toBe("");
  });

  it("skips the Mac in use when it is online but slow and another is online", () => {
    expect(
      newChatServerId(
        "remote",
        ["remote", "mac"],
        statuses({ remote: "online", mac: "online" }),
        new Set(["remote"]),
      ),
    ).toBe("mac");
  });

  it("keeps a slow Mac when it is the only one online", () => {
    expect(
      newChatServerId(
        "remote",
        ["remote", "mac"],
        statuses({ remote: "online", mac: "offline" }),
        new Set(["remote"]),
      ),
    ).toBe("remote");
  });
});

describe("newChatServerIds", () => {
  it("tries the Mac in use, then the other online Macs, the slow ones last", () => {
    expect(
      newChatServerIds(
        "b",
        ["a", "b", "c", "d"],
        statuses({ a: "online", b: "online", c: "offline", d: "online" }),
        new Set(["a"]),
      ),
    ).toEqual(["b", "d", "a"]);
  });
});

describe("startOnFirstAnsweringMac", () => {
  const project = (serverId: string) => ({ projectId: `p_${serverId}`, rootPath: "/chats" });

  it("opens on the first Mac that answers", async () => {
    const open = vi.fn((serverId: string) => Promise.resolve(project(serverId)));
    await expect(startOnFirstAnsweringMac(["remote", "mac"], open)).resolves.toEqual({
      kind: "opened",
      serverId: "remote",
      project: project("remote"),
      slowServerId: null,
    });
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("falls back to the next Mac when the first misses the deadline, naming the slow one", async () => {
    const open = (serverId: string) =>
      serverId === "remote"
        ? Promise.reject(new MacSlowError(4_000))
        : Promise.resolve(project(serverId));
    await expect(startOnFirstAnsweringMac(["remote", "mac"], open)).resolves.toEqual({
      kind: "opened",
      serverId: "mac",
      project: project("mac"),
      slowServerId: "remote",
    });
  });

  it("skips a Mac with no client", async () => {
    const open = (serverId: string) =>
      serverId === "remote" ? null : Promise.resolve(project(serverId));
    await expect(startOnFirstAnsweringMac(["remote", "mac"], open)).resolves.toMatchObject({
      kind: "opened",
      serverId: "mac",
      slowServerId: null,
    });
  });

  it("answers slow when every Mac misses the deadline", async () => {
    const open = () => Promise.reject(new MacSlowError(4_000));
    await expect(startOnFirstAnsweringMac(["remote", "mac"], open)).resolves.toEqual({
      kind: "slow",
      slowServerId: "remote",
    });
  });

  it("stops at an error that is not the deadline", async () => {
    const error = new Error("plugin missing");
    const open = vi.fn(() => Promise.reject(error));
    await expect(startOnFirstAnsweringMac(["remote", "mac"], open)).resolves.toEqual({
      kind: "failed",
      error,
    });
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("answers noMac when no Mac has a client", async () => {
    await expect(startOnFirstAnsweringMac(["remote"], () => null)).resolves.toEqual({
      kind: "noMac",
    });
  });
});

describe("withinDeadline", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("answers what the request answers in time", async () => {
    await expect(withinDeadline(Promise.resolve("ok"), 4_000)).resolves.toBe("ok");
  });

  it("rejects with MacSlowError when the request outlasts the deadline", async () => {
    vi.useFakeTimers();
    const answer = withinDeadline(new Promise<string>(() => {}), 4_000);
    const assertion = expect(answer).rejects.toBeInstanceOf(MacSlowError);
    await vi.advanceTimersByTimeAsync(4_000);
    await assertion;
  });
});
