// Added for Groupon Desk (fork of Paseo, Apache-2.0): the browser's install offer, held until Install.
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.doUnmock("@/constants/platform");
});

describe("install-prompt", () => {
  it("loads in the phone app, where React Native's window has no addEventListener", async () => {
    vi.stubGlobal("window", {});
    vi.doMock("@/constants/platform", () => ({ isWeb: false, isNative: true }));

    await expect(import("./install-prompt")).resolves.toHaveProperty("useInstallPrompt");
  });

  it("holds the browser's install offer on the web and drops it once installed", async () => {
    const listeners = new Map<string, (event: unknown) => void>();
    vi.stubGlobal("window", {
      addEventListener: (type: string, listener: (event: unknown) => void) =>
        listeners.set(type, listener),
    });
    vi.doMock("@/constants/platform", () => ({ isWeb: true, isNative: false }));
    const { useInstallPrompt } = await import("./install-prompt");
    const offer = { preventDefault: vi.fn() };

    listeners.get("beforeinstallprompt")?.(offer);
    expect(offer.preventDefault).toHaveBeenCalledOnce();
    expect(useInstallPrompt.getState().event).toBe(offer);

    listeners.get("appinstalled")?.({});
    expect(useInstallPrompt.getState().event).toBeNull();
  });
});
