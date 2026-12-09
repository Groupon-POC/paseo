/**
 * @vitest-environment jsdom
 */
// Added for Groupon Desk (fork of Paseo, Apache-2.0): the address-field shortcut never touches React Native's window.
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.doUnmock("@/constants/platform");
});

async function loadHook(isWeb: boolean) {
  vi.doMock("@/constants/platform", () => ({ isWeb, isNative: !isWeb }));
  return (await import("./url-field-shortcut")).useUrlFieldShortcut;
}

describe("useUrlFieldShortcut", () => {
  it("adds no listener in the phone app, where window has no addEventListener", async () => {
    const useUrlFieldShortcut = await loadHook(false);
    const add = vi.spyOn(window, "addEventListener");
    const focus = vi.fn();

    renderHook(() => useUrlFieldShortcut(true, focus));

    expect(add).not.toHaveBeenCalledWith("keydown", expect.anything(), true);
    add.mockRestore();
  });

  it("focuses the address field on Cmd+L on the web, and stops when unmounted", async () => {
    const useUrlFieldShortcut = await loadHook(true);
    const focus = vi.fn();
    const { unmount } = renderHook(() => useUrlFieldShortcut(true, focus));

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "l", code: "KeyL", metaKey: true }));
    expect(focus).toHaveBeenCalledOnce();

    unmount();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "l", code: "KeyL", metaKey: true }));
    expect(focus).toHaveBeenCalledOnce();
  });
});
