// Added for Groupon Desk (fork of Paseo, Apache-2.0): the gate's device sign-in, without the screen.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CoreError, type DeviceAuthPoll, type DeviceAuthStart } from "./core-client";
import {
  coreLineShown,
  runDeviceSignIn,
  signInPageAddress,
  signInPageLink,
  openLinkLine,
  type DeviceSignInDeps,
} from "./device-sign-in-model";
import { environmentChoiceOffered } from "./environments";

const openExternalUrl = vi.hoisted(() => vi.fn());
vi.mock("@/utils/open-external-url", () => ({ openExternalUrl }));

const DEVICE_URL = "https://sso.livingsocial.com/device?code=AEFZ-XHQC";

const FLOW: DeviceAuthStart = {
  deviceCode: "device-code",
  userCode: "AEFZ-XHQC",
  verificationUri: DEVICE_URL,
  expiresIn: 60,
  pollIntervalSeconds: 5,
};

function deps(answers: DeviceAuthPoll["status"][], overrides: Partial<DeviceSignInDeps> = {}) {
  let clock = 0;
  const queue = [...answers];
  return {
    start: vi.fn(async () => FLOW),
    poll: vi.fn(async (): Promise<DeviceAuthPoll> => {
      const status = queue.shift() ?? "pending";
      return status === "approved"
        ? { status, accessToken: "a", refreshToken: "r", accessTokenExpiresAt: "2026-10-22" }
        : { status };
    }),
    sleep: vi.fn(async (ms: number) => {
      clock += ms;
    }),
    now: () => clock,
    isCancelled: () => false,
    onStarted: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => openExternalUrl.mockClear());

describe("runDeviceSignIn", () => {
  it("opens the desktop browser once when the code arrives and still completes approval", async () => {
    const open = vi.fn(async () => {});
    const d = deps(["pending", "approved"], { openSignInPage: open });

    const approved = await runDeviceSignIn("https://core", "test", d);

    expect(approved?.status).toBe("approved");
    expect(open).toHaveBeenCalledExactlyOnceWith(signInPageLink(DEVICE_URL));
    expect(d.onStarted).toHaveBeenCalledBefore(open);
    expect(open).toHaveBeenCalledBefore(vi.mocked(d.poll));
  });

  it("keeps approval working through the manual link if opening the browser fails", async () => {
    const d = deps(["approved"], {
      openSignInPage: async () => {
        throw new Error("unavailable");
      },
    });

    const approved = await runDeviceSignIn("https://core", "test", d);

    expect(approved?.status).toBe("approved");
    expect(d.onStarted).toHaveBeenCalledWith(FLOW);
  });

  it("does not open a browser for a cancelled flow", async () => {
    const open = vi.fn(async () => {});
    const d = deps([], { isCancelled: () => true, openSignInPage: open });

    expect(await runDeviceSignIn("https://core", "test", d)).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it("hands the code to the screen and never opens the sign-in page itself", async () => {
    const d = deps(["pending", "approved"]);
    const approved = await runDeviceSignIn("https://api-core.livingsocial.com", "test", d);
    expect(approved?.status).toBe("approved");
    expect(d.onStarted).toHaveBeenCalledWith(FLOW);
    expect(openExternalUrl).not.toHaveBeenCalled();
    expect(d.poll).toHaveBeenCalledTimes(2);
  });

  it("polls no faster than every two seconds", async () => {
    const d = deps(["approved"], {
      start: async () => ({ ...FLOW, pollIntervalSeconds: 0 }),
    });
    await runDeviceSignIn("https://core", "test", d);
    expect(d.sleep).toHaveBeenCalledWith(2000);
  });

  it("keeps polling through a busy Core, each poll waiting longer, and still completes", async () => {
    const d = deps(["approved"]);
    vi.mocked(d.poll)
      .mockRejectedValueOnce(new CoreError("Rate exceeded", 429, { retryAfterMs: 20_000 }))
      .mockRejectedValueOnce(new CoreError("Cannot reach Core", null, { unreachable: true }));

    const approved = await runDeviceSignIn("https://core", "test", d);

    expect(approved?.status).toBe("approved");
    expect(d.poll).toHaveBeenCalledTimes(3);
    // The interval, then Core's Retry-After, then at least the interval again.
    const waits = vi.mocked(d.sleep).mock.calls.map(([ms]) => ms);
    expect(waits[0]).toBe(5_000);
    expect(waits[1]).toBe(20_000);
    expect(waits[2]).toBeGreaterThanOrEqual(5_000);
  });

  it("ends at once on an answer Core will not change, as before", async () => {
    const d = deps([]);
    vi.mocked(d.poll).mockRejectedValueOnce(new CoreError("Bad device code", 400));

    await expect(runDeviceSignIn("https://core", "test", d)).rejects.toThrow("Bad device code");
    expect(d.poll).toHaveBeenCalledTimes(1);
  });

  it("throws on a denial and on an expired code", async () => {
    await expect(runDeviceSignIn("https://core", "test", deps(["denied"]))).rejects.toThrow(
      "The sign-in was denied.",
    );
    await expect(runDeviceSignIn("https://core", "test", deps(["expired"]))).rejects.toThrow(
      "The code expired",
    );
    await expect(runDeviceSignIn("https://core", "test", deps([]))).rejects.toThrow(
      "The code expired",
    );
  });

  it("stops quietly once the screen is gone", async () => {
    const d = deps(["pending"], { isCancelled: () => true });
    await expect(runDeviceSignIn("https://core", "test", d)).resolves.toBeNull();
    expect(d.onStarted).not.toHaveBeenCalled();
  });
});

describe("the sign-in page link", () => {
  it("is a link the person's tap opens in a new tab", () => {
    expect(signInPageLink(DEVICE_URL)).toEqual({
      href: DEVICE_URL,
      target: "_blank",
      rel: "noopener noreferrer",
    });
  });

  it("refuses anything that is not an http(s) address", () => {
    expect(signInPageLink("javascript:alert(1)")).toBeNull();
    expect(signInPageLink("not a url")).toBeNull();
  });

  // The page refuses a visit without the code ("Missing code. Copy the full link from your
  // tool."), so the line names the whole link, never the bare page.
  it("names the whole link, code included, without the scheme", () => {
    expect(signInPageAddress(DEVICE_URL)).toBe("sso.livingsocial.com/device?code=AEFZ-XHQC");
    expect(openLinkLine(DEVICE_URL)).toBe(
      "or open sso.livingsocial.com/device?code=AEFZ-XHQC in any browser",
    );
    expect(signInPageAddress("https://sso.livingsocial.com/")).toBe("sso.livingsocial.com");
    expect(openLinkLine("javascript:alert(1)")).toBeNull();
    expect(openLinkLine("nope")).toBeNull();
  });
});

describe("the Core line", () => {
  it("is hidden in a release build, which signs in to production alone", () => {
    expect(coreLineShown(environmentChoiceOffered(false, undefined))).toBe(false);
  });

  it("stays in a build that offers a choice of Core", () => {
    expect(coreLineShown(environmentChoiceOffered(true, undefined))).toBe(true);
    expect(coreLineShown(environmentChoiceOffered(false, "all"))).toBe(true);
  });
});
