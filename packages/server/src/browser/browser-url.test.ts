// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests of the addresses a daemon-hosted browser tab may open.
import { describe, expect, test } from "vitest";
import {
  BlockedBrowserUrlError,
  isAllowedBrowserUrl,
  loggableBrowserUrl,
  normalizeBrowserUrl,
  resolveBrowserTabUrl,
  sanitizeLogMessage,
  sanitizedErrorMessage,
} from "./browser-url.js";

describe("normalizeBrowserUrl", () => {
  test.each([
    ["", "https://example.com"],
    ["   ", "https://example.com"],
    ["localhost:3000/path", "http://localhost:3000/path"],
    ["127.0.0.1", "http://127.0.0.1"],
    ["[::1]:8080", "http://[::1]:8080"],
    ["example.com/a?b=1", "https://example.com/a?b=1"],
    ["//cdn.example.com/x", "https://cdn.example.com/x"],
    ["http://example.com", "http://example.com"],
    ["about:blank", "about:blank"],
  ])("normalizes %j to %s", (input, expected) => {
    expect(normalizeBrowserUrl(input)).toBe(expected);
  });
});

describe("resolveBrowserTabUrl", () => {
  test("accepts http, https and about:blank", () => {
    expect(resolveBrowserTabUrl("https://groupon.com")).toBe("https://groupon.com");
    expect(resolveBrowserTabUrl("localhost")).toBe("http://localhost");
    expect(resolveBrowserTabUrl("about:blank")).toBe("about:blank");
  });

  test.each([
    ["file:///etc/passwd", "file:"],
    ["javascript:alert(1)", "javascript:"],
    ["chrome://settings", "chrome:"],
    ["about:config", "about:"],
  ])("refuses %s by its scheme", (input, protocol) => {
    expect(() => resolveBrowserTabUrl(input)).toThrow(new BlockedBrowserUrlError(protocol).message);
    expect(() => resolveBrowserTabUrl(input)).toThrow(
      `Blocked unsupported browser URL: ${protocol}`,
    );
  });
});

describe("loggableBrowserUrl", () => {
  test("drops the query string and the fragment", () => {
    expect(loggableBrowserUrl("https://example.com/path/x?token=secret#frag")).toBe(
      "https://example.com/path/x",
    );
  });

  test("names an invalid address without echoing it", () => {
    expect(loggableBrowserUrl("not a url")).toBe("(invalid url)");
  });
});

describe("isAllowedBrowserUrl", () => {
  test("http(s) and about:blank pass, error pages and files do not", () => {
    expect(isAllowedBrowserUrl("https://a.test/x?y=1")).toBe(true);
    expect(isAllowedBrowserUrl("about:blank")).toBe(true);
    expect(isAllowedBrowserUrl("chrome-error://chromewebdata/")).toBe(false);
    expect(isAllowedBrowserUrl("file:///etc/hosts")).toBe(false);
    expect(isAllowedBrowserUrl("not a url")).toBe(false);
  });
});

describe("sanitizeLogMessage", () => {
  test("strips the query and the fragment of every address in a message", () => {
    expect(
      sanitizeLogMessage(
        'net::ERR_FAILED at https://a.test/login?token=secret#x, then "http://b.test/p?k=v"',
      ),
    ).toBe('net::ERR_FAILED at https://a.test/login, then "http://b.test/p"');
    expect(sanitizedErrorMessage(new Error("Timeout at https://a.test/?s=1"))).toBe(
      "Timeout at https://a.test/",
    );
    expect(sanitizedErrorMessage("plain")).toBe("plain");
  });
});
