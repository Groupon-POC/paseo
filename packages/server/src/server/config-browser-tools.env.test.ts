// Added for Groupon Desk (fork of Paseo, Apache-2.0): PASEO_BROWSER_TOOLS_ENABLED over the persisted browser tools opt-in.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";

import { loadConfig } from "./config.js";

const roots: string[] = [];

async function createPaseoHome(config: unknown): Promise<string> {
  const root = await mkdtemp(path.join(os.tmpdir(), "paseo-config-browser-tools-env-"));
  roots.push(root);
  const paseoHome = path.join(root, ".paseo");
  await mkdir(paseoHome, { recursive: true });
  await writeFile(path.join(paseoHome, "config.json"), JSON.stringify(config, null, 2));
  return paseoHome;
}

describe("PASEO_BROWSER_TOOLS_ENABLED", () => {
  afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  test("switches the browser tools on over a persisted config that has them off", async () => {
    const home = await createPaseoHome({
      version: 1,
      daemon: { browserTools: { enabled: false } },
    });

    const config = loadConfig(home, { env: { PASEO_BROWSER_TOOLS_ENABLED: "true" } });

    expect(config.browserToolsEnabled).toBe(true);
    expect(config.configReload?.overrideControlledPaths).toContain("daemon.browserTools.enabled");
  });

  test("switches them off over a persisted opt-in", async () => {
    const home = await createPaseoHome({ version: 1, daemon: { browserTools: { enabled: true } } });

    expect(
      loadConfig(home, { env: { PASEO_BROWSER_TOOLS_ENABLED: " FALSE " } }).browserToolsEnabled,
    ).toBe(false);
  });

  test("a value that is neither true nor false leaves the persisted setting in charge", async () => {
    const home = await createPaseoHome({ version: 1, daemon: { browserTools: { enabled: true } } });

    const config = loadConfig(home, { env: { PASEO_BROWSER_TOOLS_ENABLED: "yes" } });

    expect(config.browserToolsEnabled).toBe(true);
    expect(config.configReload?.overrideControlledPaths).not.toContain(
      "daemon.browserTools.enabled",
    );
  });
});
