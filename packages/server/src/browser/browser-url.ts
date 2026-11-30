// Added for Groupon Desk (fork of Paseo, Apache-2.0): the addresses a daemon-hosted browser tab may open, normalized the way the work window's own browser normalized them.

const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "about:"]);

/**
 * Empty opens the example page; localhost and bare addresses are plain http; anything without a
 * scheme is https. Mirrors packages/app/src/desktop/browser/store/state.ts (normalizeBrowserUrl).
 */
export function normalizeBrowserUrl(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) {
    return "https://example.com";
  }
  if (/^(localhost|\d{1,3}(?:\.\d{1,3}){3}|\[[\da-fA-F:.]+])(?::\d+)?(?:[/?#]|$)/.test(trimmed)) {
    return `http://${trimmed}`;
  }
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }
  return `https://${trimmed}`;
}

export class BlockedBrowserUrlError extends Error {
  public constructor(public readonly protocol: string) {
    super(`Blocked unsupported browser URL: ${protocol}`);
    this.name = "BlockedBrowserUrlError";
  }
}

/** Only http(s) pages and about:blank open in the daemon's browser; the rest is refused by scheme. */
export function assertAllowedBrowserUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new BlockedBrowserUrlError(url.split(":")[0] || url);
  }
  if (
    !ALLOWED_PROTOCOLS.has(parsed.protocol) ||
    (parsed.protocol === "about:" && url !== "about:blank")
  ) {
    throw new BlockedBrowserUrlError(parsed.protocol);
  }
  return url;
}

export function isAllowedBrowserUrl(url: string): boolean {
  try {
    assertAllowedBrowserUrl(url);
    return true;
  } catch {
    return false;
  }
}

export function resolveBrowserTabUrl(value: string | null | undefined): string {
  return assertAllowedBrowserUrl(normalizeBrowserUrl(value));
}

/** The address as it goes to a log line: origin and path, never the query or the fragment. */
export function loggableBrowserUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return "(invalid url)";
  }
}

const HTTP_URL_PATTERN = /https?:\/\/[^\s"'<>)\]]*[^\s"'<>)\],.;:!?]/g;

/** A message as it may be logged: every http(s) address in it loses its query and fragment. */
export function sanitizeLogMessage(message: string): string {
  return message.replace(HTTP_URL_PATTERN, (url) => loggableBrowserUrl(url));
}

export function sanitizedErrorMessage(error: unknown): string {
  return sanitizeLogMessage(error instanceof Error ? error.message : String(error));
}
