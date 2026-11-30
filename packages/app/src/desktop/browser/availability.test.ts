// Added for Groupon Desk (fork of Paseo, Apache-2.0): the daemon browser is for the daemon's owner on a daemon that hosts tabs.
import { describe, expect, it } from "vitest";
import type { DaemonServerInfo } from "@/stores/session-store";
import { daemonBrowserUnavailableReason, isDaemonBrowserAvailable } from "./availability";

function serverInfo(overrides: Partial<DaemonServerInfo>): DaemonServerInfo {
  return { serverId: "mac-a", hostname: "mac-a", version: "1.0.0", ...overrides };
}

describe("isDaemonBrowserAvailable", () => {
  it("is true only with the feature and the owner's permission", () => {
    expect(
      isDaemonBrowserAvailable(
        serverInfo({
          features: { daemonBrowser: true },
          permissions: ["daemon.read", "daemon.manage"],
        }),
      ),
    ).toBe(true);
  });

  it("is false for a daemon without the feature, even for its owner", () => {
    expect(isDaemonBrowserAvailable(serverInfo({ permissions: ["daemon.manage"] }))).toBe(false);
    expect(
      isDaemonBrowserAvailable(
        serverInfo({ features: { daemonBrowser: false }, permissions: ["daemon.manage"] }),
      ),
    ).toBe(false);
  });

  it("is false for a colleague's session on a daemon that hosts tabs", () => {
    expect(
      isDaemonBrowserAvailable(
        serverInfo({ features: { daemonBrowser: true }, permissions: ["workspace.read"] }),
      ),
    ).toBe(false);
    expect(isDaemonBrowserAvailable(serverInfo({ features: { daemonBrowser: true } }))).toBe(false);
  });

  it("is false with no server info at all", () => {
    expect(isDaemonBrowserAvailable(null)).toBe(false);
    expect(isDaemonBrowserAvailable(undefined)).toBe(false);
  });
});

describe("daemonBrowserUnavailableReason", () => {
  it("repeats the daemon's reason while its browser is off", () => {
    expect(
      daemonBrowserUnavailableReason(
        serverInfo({
          capabilities: { browser: { enabled: false, reason: "Chromium is not installed." } },
        }),
      ),
    ).toBe("Chromium is not installed.");
  });

  it("has nothing to say when the browser is on or the daemon does not report one", () => {
    expect(
      daemonBrowserUnavailableReason(
        serverInfo({ capabilities: { browser: { enabled: true, reason: "" } } }),
      ),
    ).toBeNull();
    expect(
      daemonBrowserUnavailableReason(
        serverInfo({ capabilities: { browser: { enabled: false, reason: "   " } } }),
      ),
    ).toBeNull();
    expect(daemonBrowserUnavailableReason(serverInfo({}))).toBeNull();
  });
});
