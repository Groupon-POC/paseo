// Added for Groupon Desk (fork of Paseo, Apache-2.0): tests of the addresses a daemon-hosted browser tab may open.
import { describe, expect, test } from "vitest";
import {
  BlockedBrowserUrlError,
  loggableBrowserUrl,
  normalizeBrowserUrl,
  resolveBrowserTabUrl,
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
