// Added for Groupon Desk (fork of Paseo, Apache-2.0): a Mac on the hub becomes a host only when its offer opens, through the door or through Core; the list is read again on a schedule; a forgotten Mac's host goes.
import { createCipheriv, hkdfSync, randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const upsertTrustedOffer = vi.fn(
  async (_url: string, _label?: string, relay?: { endpoint: string; useTls: boolean }) => ({
    serverId: "srv_test",
    connections: [
      {
        id: `relay:${relay?.endpoint ?? "127.0.0.1:6871"}`,
        type: "relay",
        relayEndpoint: relay?.endpoint ?? "127.0.0.1:6871",
      },
    ],
  }),
);
const upsertConnectionFromListen = vi.fn(
  async (_input: { listenAddress: string; serverId: string; hostname: string | null }) => ({
    serverId: "srv_test",
  }),
);
const savedHosts: { current: unknown[] } = { current: [] };
const removeHost = vi.fn(async (_serverId: string) => undefined);
vi.mock("@/runtime/host-runtime", () => ({
  getHostRuntimeStore: () => ({
    upsertTrustedOffer,
    upsertConnectionFromListen,
    getHosts: () => savedHosts.current,
    removeHost,
  }),
  isHostRuntimeConnected: () => false,
  useHostRegistryStatus: () => "ready",
}));
vi.mock("@/hooks/use-app-visible", () => ({
  useAppVisible: () => true,
  useAppActivelyVisible: () => true,
}));
const session: { sealKey: Uint8Array | null; coreUrl: string } = {
  sealKey: null,
  coreUrl: "https://api-core.livingsocial.com",
};
vi.mock("./session", () => ({
  useGrouponStore: { getState: () => session },
  grouponRequest: vi.fn(),
}));
const fetchMachines = vi.fn();
vi.mock("./hub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./hub")>()),
  fetchMachines: () => fetchMachines(),
}));
vi.mock("./local-daemon", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./local-daemon")>()),
  readLocalDaemons: async () => [],
}));

const {
  addMachine,
  createHubResync,
  forgottenHostIds,
  HUB_EVENT_RESYNC_GAP_MS,
  relayForDevice,
  useHubMachinesStore,
} = await import("./hub-sync");
const { sealKeyFromVaultKey } = await import("./crypto");
const { CoreError } = await import("./core-client");

const LABEL = "groupon-desk-relay/1";
const vaultKey = Buffer.alloc(32, 3);

/** The hand's seal (monorepo `hand/seal.ts`), here to make a fixture. */
function sealAsTheHand(plain: string, scope: string, kind: string, key: Buffer): string {
  const relay = Buffer.from(hkdfSync("sha256", key, Buffer.alloc(0), Buffer.from(LABEL), 32));
  const seal = Buffer.from(
    hkdfSync("sha256", relay, Buffer.alloc(0), Buffer.from(`${LABEL}/seal`), 32),
  );
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", seal, nonce);
  cipher.setAAD(Buffer.from(`${LABEL}:${scope}:${kind}`));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([nonce, body, cipher.getAuthTag()]).toString("base64");
}

const OFFER = `https://app.paseo.sh/#offer=${Buffer.from(
  JSON.stringify({
    v: 2,
    serverId: "srv_test",
    daemonPublicKeyB64: "a2V5",
    relay: { endpoint: "127.0.0.1:6871", useTls: false },
  }),
).toString("base64url")}`;

function machine(overrides: Record<string, unknown> = {}) {
  return {
    machine: "mac-1",
    name: "Tomas's MacBook",
    model: null,
    alias: "Studio",
    isPrimary: true,
    lastSeenAt: "2026-10-19T10:00:00.000Z",
    relaySessionId: "srv_test",
    relayConnectedAt: "2026-10-19T10:00:00.000Z",
    relayOfferSealed: sealAsTheHand(OFFER, "mac-1", "paseo_offer", vaultKey),
    ...overrides,
  };
}

describe("relayForDevice", () => {
  it("keeps the hand's door on a Mac that runs a hand, and goes to Core everywhere else", () => {
    const local = [{ serverId: "srv_test", listen: "127.0.0.1:6870" }];

    expect(relayForDevice(local, "http://localhost:4100")).toBeNull();
    expect(relayForDevice([], "http://localhost:4100")).toEqual({
      endpoint: "localhost:4100",
      useTls: false,
    });
    expect(relayForDevice([], "https://api-core.livingsocial.com")).toEqual({
      endpoint: "api-core.livingsocial.com:443",
      useTls: true,
    });
  });
});

describe("addMachine", () => {
  const sealKey = sealKeyFromVaultKey(new Uint8Array(vaultKey));
  beforeEach(() => {
    upsertTrustedOffer.mockClear();
    upsertConnectionFromListen.mockClear();
  });

  it("opens the offer with the seal key and adds the Mac under its alias", async () => {
    const view = await addMachine(machine(), sealKey);
    expect(view).toMatchObject({ state: "added", serverId: "srv_test", label: "Studio" });
    // An older hand's seal: the offer URL alone, so no password goes with it.
    expect(upsertTrustedOffer).toHaveBeenCalledWith(OFFER, "Studio", undefined, undefined);
    expect(upsertConnectionFromListen).not.toHaveBeenCalled();
    expect(view.direct).toBeNull();
    expect(view.relay).toBe("127.0.0.1:6871");
  });

  it("adds the Mac with the daemon's password the hand sealed beside the offer", async () => {
    const sealed = sealAsTheHand(
      JSON.stringify({ v: 1, offerUrl: OFFER, password: "pw-studio" }),
      "mac-1",
      "paseo_offer",
      vaultKey,
    );
    const viaCore = { endpoint: "api-core.livingsocial.com:443", useTls: true };

    const view = await addMachine(machine({ relayOfferSealed: sealed }), sealKey, [], viaCore);

    expect(view).toMatchObject({ state: "added", serverId: "srv_test" });
    expect(upsertTrustedOffer).toHaveBeenCalledWith(OFFER, "Studio", viaCore, "pw-studio");
  });

  it("lists the Mac as failed, without adding it, when its pairing is JSON this window cannot read", async () => {
    const sealed = sealAsTheHand(
      JSON.stringify({ v: 9, offerUrl: OFFER }),
      "mac-1",
      "paseo_offer",
      vaultKey,
    );

    const view = await addMachine(machine({ relayOfferSealed: sealed }), sealKey);

    expect(view.state).toBe("failed");
    expect(upsertTrustedOffer).not.toHaveBeenCalled();
  });

  it("adds the Mac through Core when the device has no door, with the offer's own daemon key", async () => {
    const viaCore = { endpoint: "api-core.livingsocial.com:443", useTls: true };

    const view = await addMachine(machine(), sealKey, [], viaCore);

    expect(upsertTrustedOffer).toHaveBeenCalledWith(OFFER, "Studio", viaCore, undefined);
    expect(view).toMatchObject({
      state: "added",
      relay: "api-core.livingsocial.com:443",
      direct: null,
    });
  });

  it("gives the Mac the app runs on a direct connection beside the relay", async () => {
    const local = [
      { serverId: "srv_other", listen: "127.0.0.1:6990" },
      { serverId: "srv_test", listen: "127.0.0.1:6870" },
    ];
    const view = await addMachine(machine(), sealKey, local);
    expect(view).toMatchObject({ state: "added", direct: "127.0.0.1:6870" });
    expect(upsertConnectionFromListen).toHaveBeenCalledWith({
      listenAddress: "127.0.0.1:6870",
      serverId: "srv_test",
      hostname: "Studio",
    });
  });

  it("adds nothing for a Mac without an offer, or one sealed for another Mac or vault", async () => {
    expect((await addMachine(machine({ relayOfferSealed: null }), sealKey)).state).toBe("noOffer");
    const otherMac = machine({
      relayOfferSealed: sealAsTheHand(OFFER, "mac-2", "paseo_offer", vaultKey),
    });
    expect((await addMachine(otherMac, sealKey)).state).toBe("sealedElsewhere");
    const otherVault = machine({
      relayOfferSealed: sealAsTheHand(OFFER, "mac-1", "paseo_offer", Buffer.alloc(32, 9)),
    });
    expect((await addMachine(otherVault, sealKey)).state).toBe("sealedElsewhere");
    expect(upsertTrustedOffer).not.toHaveBeenCalled();
  });

  it("marks this Mac by Groupon Desk's id even without an offer or a daemon, and by a direct daemon", async () => {
    const withoutHand = await addMachine(
      machine({ relayOfferSealed: null }),
      sealKey,
      [],
      null,
      "mac-1",
    );
    expect(withoutHand).toMatchObject({ state: "noOffer", thisMac: true, direct: null });
    expect((await addMachine(machine(), sealKey, [], null, "mac-2")).thisMac).toBe(false);
    const local = [{ serverId: "srv_test", listen: "127.0.0.1:6870" }];
    expect((await addMachine(machine(), sealKey, local)).thisMac).toBe(true);
  });

  it("says why when the host runtime refuses the offer", async () => {
    upsertTrustedOffer.mockRejectedValueOnce(new Error("bad offer"));
    const view = await addMachine(machine({ alias: null }), sealKey);
    expect(view).toMatchObject({
      state: "failed",
      serverId: "srv_test",
      label: "Tomas's MacBook",
      error: "bad offer",
    });
  });
});

/** A sync that stays in flight until the test settles it. */
function pendingSync() {
  const settles: Array<() => void> = [];
  const sync = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        settles.push(resolve);
      }),
  );
  const settle = async () => {
    for (const resolve of settles.splice(0)) resolve();
    await Promise.resolve();
    await Promise.resolve();
  };
  return { sync, settle };
}

describe("createHubResync", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads the hub when asked and never on a timer of its own", async () => {
    const sync = vi.fn(async () => undefined);
    const resync = createHubResync({ sync });

    resync.syncNow();
    await vi.advanceTimersByTimeAsync(10 * 60_000);

    expect(sync).toHaveBeenCalledTimes(1);
    resync.stop();
  });

  it("reads on a nudge (a hub Mac's connection), but not twice within the gap", async () => {
    const sync = vi.fn(async () => undefined);
    const resync = createHubResync({ sync });
    resync.syncNow();
    await vi.advanceTimersByTimeAsync(0);
    sync.mockClear();

    resync.nudge();
    expect(sync).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(HUB_EVENT_RESYNC_GAP_MS);
    resync.nudge();
    expect(sync).toHaveBeenCalledTimes(1);
    resync.nudge();
    expect(sync).toHaveBeenCalledTimes(1);
    resync.stop();
  });

  it("never starts a read while one is in flight, and reads once more after it for a push meanwhile", async () => {
    const { sync, settle } = pendingSync();
    const resync = createHubResync({ sync });

    resync.syncNow();
    resync.syncNow();
    resync.nudge();
    resync.syncNow();
    expect(sync).toHaveBeenCalledTimes(1);

    await settle();
    expect(sync).toHaveBeenCalledTimes(2);
    resync.stop();
  });

  it("waits for the next push after a read that failed with an answer", async () => {
    const sync = vi.fn(async () => {
      throw new Error("hub down");
    });
    const resync = createHubResync({ sync });

    resync.syncNow();
    await vi.advanceTimersByTimeAsync(10 * 60_000);

    expect(sync).toHaveBeenCalledTimes(1);
    resync.stop();
  });
});

describe("createHubResync under an overloaded Core", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("asks again after the back-off, and holds every push and nudge until it has passed", async () => {
    const sync = vi.fn(async (): Promise<void> => {
      throw new CoreError("Rate exceeded", 429);
    });
    const resync = createHubResync({ sync, random: () => 0.999 });

    resync.syncNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(sync).toHaveBeenCalledTimes(1);
    // The first failure waits about 1 s: a push meanwhile adds nothing.
    resync.syncNow();
    resync.nudge();
    expect(sync).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sync).toHaveBeenCalledTimes(2);

    // Once a read succeeds, nothing more until the next push.
    sync.mockImplementation(async () => undefined);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(sync).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(sync).toHaveBeenCalledTimes(3);
    resync.stop();
  });

  it("honours Core's Retry-After", async () => {
    const sync = vi.fn(async () => {
      throw new CoreError("Busy", 503, { retryAfterMs: 120_000 });
    });
    const resync = createHubResync({ sync, random: () => 0.5 });
    resync.syncNow();

    await vi.advanceTimersByTimeAsync(119_000);
    resync.nudge();
    expect(sync).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(sync).toHaveBeenCalledTimes(2);
    resync.stop();
  });

  it("stops asking once stopped", async () => {
    const sync = vi.fn(async () => {
      throw new CoreError("Busy", 503);
    });
    const resync = createHubResync({ sync, random: () => 0.5 });
    resync.syncNow();
    await vi.advanceTimersByTimeAsync(0);

    resync.stop();
    await vi.advanceTimersByTimeAsync(10 * 60_000);

    expect(sync).toHaveBeenCalledTimes(1);
  });
});

describe("useHubMachinesStore.sync", () => {
  beforeEach(() => {
    session.sealKey = sealKeyFromVaultKey(new Uint8Array(vaultKey));
    fetchMachines.mockReset();
    useHubMachinesStore.setState({ machines: [], syncing: false, lastSyncAt: null, error: null });
  });
  afterEach(() => {
    session.sealKey = null;
  });

  it("asks the hub once while a read is in flight", async () => {
    let answer: (value: { machines: unknown[] }) => void = () => undefined;
    fetchMachines.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { sync } = useHubMachinesStore.getState();

    const first = sync();
    const second = sync();
    answer({ machines: [machine()] });
    await Promise.all([first, second]);

    expect(fetchMachines).toHaveBeenCalledTimes(1);
    expect(useHubMachinesStore.getState().machines).toHaveLength(1);
  });

  it("keeps the last list and the error line through a failing read until one succeeds", async () => {
    fetchMachines.mockResolvedValueOnce({ machines: [machine()] });
    const { sync } = useHubMachinesStore.getState();
    await sync();
    const listed = useHubMachinesStore.getState();

    fetchMachines.mockRejectedValueOnce(new Error("hub down"));
    await sync();
    expect(useHubMachinesStore.getState()).toMatchObject({
      machines: listed.machines,
      lastSyncAt: listed.lastSyncAt,
      error: "hub down",
    });

    let answer: (value: { machines: unknown[] }) => void = () => undefined;
    fetchMachines.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const retry = sync();
    expect(useHubMachinesStore.getState()).toMatchObject({ syncing: true, error: "hub down" });
    answer({ machines: [machine()] });
    await retry;
    expect(useHubMachinesStore.getState().error).toBeNull();
  });
});

/** A saved host as Paseo keeps it: through a relay, or this Mac's own daemon directly. */
function savedHost(serverId: string, via: "relay" | "direct" = "relay") {
  return {
    serverId,
    label: serverId,
    appearance: { color: null, icon: null },
    lifecycle: {},
    connections: [
      via === "relay"
        ? {
            id: `relay:${serverId}`,
            type: "relay" as const,
            relayEndpoint: "127.0.0.1:6871",
            daemonPublicKeyB64: "a2V5",
          }
        : { id: `direct:${serverId}`, type: "directTcp" as const, endpoint: "127.0.0.1:6767" },
    ],
    preferredConnectionId: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

function machineView(
  state: "added" | "noOffer" | "sealedElsewhere" | "failed",
  serverId: string | null,
) {
  return {
    machine: machine(),
    label: "Studio",
    state,
    serverId,
    direct: null,
    thisMac: false,
    relay: null,
    error: null,
  };
}

describe("forgottenHostIds", () => {
  it("names the relay host of a Mac the hub no longer lists", () => {
    const hosts = [savedHost("srv_kept"), savedHost("srv_gone")];

    expect(forgottenHostIds(hosts as never, [machineView("added", "srv_kept")])).toEqual([
      "srv_gone",
    ]);
  });

  it("keeps this Mac's own daemon, reached directly", () => {
    const hosts = [savedHost("srv_kept"), savedHost("srv_local", "direct")];

    expect(forgottenHostIds(hosts as never, [machineView("added", "srv_kept")])).toEqual([]);
  });

  it("keeps every host while a Mac's offer failed to open without naming its daemon", () => {
    const hosts = [savedHost("srv_kept"), savedHost("srv_unknown")];

    expect(
      forgottenHostIds(hosts as never, [
        machineView("added", "srv_kept"),
        machineView("failed", null),
      ]),
    ).toEqual([]);
  });

  it("keeps the host of a Mac whose offer the runtime refused, by the offer's daemon", () => {
    const hosts = [savedHost("srv_refused")];

    expect(forgottenHostIds(hosts as never, [machineView("failed", "srv_refused")])).toEqual([]);
  });

  it("removes nothing when the hub lists no Mac at all", () => {
    expect(forgottenHostIds([savedHost("srv_any")] as never, [])).toEqual([]);
  });
});

describe("useHubMachinesStore.sync: a forgotten Mac", () => {
  beforeEach(() => {
    session.sealKey = sealKeyFromVaultKey(new Uint8Array(vaultKey));
    fetchMachines.mockReset();
    removeHost.mockClear();
    useHubMachinesStore.setState({ machines: [], syncing: false, lastSyncAt: null, error: null });
  });
  afterEach(() => {
    session.sealKey = null;
    savedHosts.current = [];
  });

  it("removes the saved host of a Mac the hub forgot, and keeps the ones it still lists", async () => {
    savedHosts.current = [savedHost("srv_test"), savedHost("srv_forgotten")];
    fetchMachines.mockResolvedValue({ machines: [machine()] });

    await useHubMachinesStore.getState().sync();

    expect(removeHost).toHaveBeenCalledTimes(1);
    expect(removeHost).toHaveBeenCalledWith("srv_forgotten");
    expect(useHubMachinesStore.getState().machines.map((listed) => listed.serverId)).toEqual([
      "srv_test",
    ]);
  });

  it("removes nothing after a failed read", async () => {
    savedHosts.current = [savedHost("srv_forgotten")];
    fetchMachines.mockRejectedValue(new Error("hub down"));

    await useHubMachinesStore.getState().sync();

    expect(removeHost).not.toHaveBeenCalled();
  });
});
