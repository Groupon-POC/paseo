// Added for Groupon Desk (fork of Paseo, Apache-2.0): the daemon's own Chromium through playwright-core, loaded on first use: Google Chrome when the Mac has it, else Playwright's Chromium downloaded under the daemon's home.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { Logger } from "pino";
import type { Browser, BrowserContext, CDPSession, Page } from "playwright-core";
import type {
  DaemonBrowserCapabilityState,
  DaemonBrowserInstance,
  DaemonBrowserLaunch,
  DaemonBrowserPage,
  DaemonBrowserPageEvents,
  DaemonBrowserRuntime,
  DaemonCdpSession,
} from "./browser-runtime.js";

type PlaywrightModule = typeof import("playwright-core");

export interface PlaywrightBrowserRuntimeOptions {
  paseoHome: string;
  logger: Logger;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  homeDirectory?: string;
}

const MAC_CHROME_PATHS = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];
const LINUX_CHROME_COMMANDS = [
  "google-chrome",
  "google-chrome-stable",
  "chromium",
  "chromium-browser",
];
const WINDOWS_CHROME_PATHS = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
];

export function findInstalledChrome(options: {
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
  homeDirectory: string;
}): string | null {
  if (options.platform === "darwin") {
    for (const candidate of MAC_CHROME_PATHS) {
      const absolute = candidate.startsWith("/")
        ? candidate
        : join(options.homeDirectory, candidate);
      if (existsSync(absolute)) return absolute;
    }
    return null;
  }
  if (options.platform === "win32") {
    return WINDOWS_CHROME_PATHS.find((candidate) => existsSync(candidate)) ?? null;
  }
  const pathEntries = (options.env.PATH ?? "").split(":").filter((entry) => entry.length > 0);
  for (const command of LINUX_CHROME_COMMANDS) {
    for (const directory of pathEntries) {
      const candidate = join(directory, command);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

export function createPlaywrightBrowserRuntime(
  options: PlaywrightBrowserRuntimeOptions,
): DaemonBrowserRuntime {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const homeDirectory = options.homeDirectory ?? env.HOME ?? "";
  const logger = options.logger;
  const profilePath = join(options.paseoHome, "browser-profile");
  const browsersPath = env.PLAYWRIGHT_BROWSERS_PATH ?? join(options.paseoHome, "browsers");
  const require = createRequire(import.meta.url);
  let playwrightModule: Promise<PlaywrightModule> | null = null;

  function playwrightPackageDirectory(): string | null {
    try {
      return dirname(require.resolve("playwright-core/package.json"));
    } catch {
      return null;
    }
  }

  function importPlaywright(): Promise<PlaywrightModule> {
    if (playwrightModule) return playwrightModule;
    // playwright-core fixes its browsers directory from PLAYWRIGHT_BROWSERS_PATH when its module
    // loads, so the daemon's own default is set for that one import and taken back at once: agents
    // the daemon spawns later keep the environment they had.
    const ownDefault = env.PLAYWRIGHT_BROWSERS_PATH === undefined;
    if (ownDefault) process.env.PLAYWRIGHT_BROWSERS_PATH = browsersPath;
    playwrightModule = import("playwright-core").finally(() => {
      if (ownDefault) delete process.env.PLAYWRIGHT_BROWSERS_PATH;
    });
    return playwrightModule;
  }

  async function installPlaywrightChromium(): Promise<void> {
    const packageDirectory = playwrightPackageDirectory();
    if (!packageDirectory) throw new Error("playwright-core is not installed with the daemon");
    const cli = join(packageDirectory, "cli.js");
    logger.info({ browsersPath }, "daemon_browser_download_started");
    await new Promise<void>((resolve, reject) => {
      const child = spawn(process.execPath, [cli, "install", "chromium", "--no-shell"], {
        env: { ...env, PLAYWRIGHT_BROWSERS_PATH: browsersPath },
        stdio: "ignore",
      });
      child.once("error", reject);
      child.once("exit", (code) => {
        if (code === 0) resolve();
        else reject(new Error(`Chromium download failed with exit code ${code ?? "unknown"}`));
      });
    });
    logger.info({ browsersPath }, "daemon_browser_download_finished");
  }

  return {
    capabilityState(): DaemonBrowserCapabilityState {
      const chrome = findInstalledChrome({ platform, env, homeDirectory });
      if (chrome) return { enabled: true, reason: "" };
      if (playwrightPackageDirectory()) return { enabled: true, reason: "" };
      return {
        enabled: false,
        reason:
          "Google Chrome is not installed and playwright-core, which would download a Chromium, is missing from the daemon.",
      };
    },

    async launch(): Promise<DaemonBrowserLaunch> {
      const chrome = findInstalledChrome({ platform, env, homeDirectory });
      const playwright = await importPlaywright();
      let executable = chrome;
      if (!executable) {
        executable = playwright.chromium.executablePath();
        if (!existsSync(executable)) {
          await installPlaywrightChromium();
        }
      }
      const context = await playwright.chromium.launchPersistentContext(profilePath, {
        headless: true,
        executablePath: executable,
        ignoreDefaultArgs: ["--enable-automation"],
        args: ["--disable-blink-features=AutomationControlled"],
        viewport: null,
      });
      const userAgent = await readCleanUserAgent(context);
      return {
        instance: adaptContext(context, userAgent),
        executable,
        headless: true,
        profilePath,
      };
    },
  };
}

async function readCleanUserAgent(context: BrowserContext): Promise<string> {
  const probe = context.pages()[0] ?? (await context.newPage());
  const reported = await probe.evaluate("navigator.userAgent");
  await probe.close();
  return String(reported).replace("HeadlessChrome", "Chrome").replace("Headless", "");
}

function adaptContext(context: BrowserContext, userAgent: string): DaemonBrowserInstance {
  const browser: Browser | null = context.browser();
  return {
    userAgent,
    newPage: async () => adaptPage(await context.newPage()),
    onDisconnected: (listener) => {
      context.once("close", listener);
      browser?.once("disconnected", listener);
    },
    close: async () => {
      await context.close();
    },
  };
}

function adaptPage(page: Page): DaemonBrowserPage {
  return {
    url: () => page.url(),
    title: () => page.title(),
    goto: async (url) => {
      await page.goto(url, { waitUntil: "load" });
    },
    goBack: async () => {
      await page.goBack({ waitUntil: "load" });
    },
    goForward: async () => {
      await page.goForward({ waitUntil: "load" });
    },
    reload: async () => {
      await page.reload({ waitUntil: "load" });
    },
    evaluate: (code) => page.evaluate(code),
    screenshotPng: async () => new Uint8Array(await page.screenshot({ type: "png" })),
    bringToFront: () => page.bringToFront(),
    createCdpSession: async () => adaptCdpSession(await page.context().newCDPSession(page)),
    close: () => page.close(),
    isClosed: () => page.isClosed(),
    on: <K extends keyof DaemonBrowserPageEvents>(
      event: K,
      listener: DaemonBrowserPageEvents[K],
    ) => {
      switch (event) {
        case "navigated":
          page.on("framenavigated", (frame) => {
            if (frame === page.mainFrame()) {
              (listener as DaemonBrowserPageEvents["navigated"])(frame.url());
            }
          });
          return;
        case "console":
          page.on("console", listener as DaemonBrowserPageEvents["console"]);
          return;
        case "dialog":
          page.on("dialog", listener as DaemonBrowserPageEvents["dialog"]);
          return;
        case "popup":
          page.on("popup", (popup) => {
            (listener as DaemonBrowserPageEvents["popup"])(adaptPage(popup));
          });
          return;
        case "load":
          page.on("load", listener as () => void);
          return;
        case "domcontentloaded":
          page.on("domcontentloaded", listener as () => void);
          return;
        case "close":
          page.on("close", listener as () => void);
          return;
        case "crash":
          page.on("crash", listener as () => void);
          return;
      }
    },
  };
}

function adaptCdpSession(session: CDPSession): DaemonCdpSession {
  // Playwright types `send` by the protocol's method map; the daemon addresses the protocol by
  // name, so the one loose call lives here.
  const send = session.send.bind(session) as (
    method: string,
    params?: Record<string, unknown>,
  ) => Promise<unknown>;
  return {
    send,
    on: (event, listener) => {
      session.on(event as never, listener as never);
    },
    off: (event, listener) => {
      session.off(event as never, listener as never);
    },
    detach: () => session.detach(),
  };
}
