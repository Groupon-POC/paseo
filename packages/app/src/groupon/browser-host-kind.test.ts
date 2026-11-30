// Added for Groupon Desk (fork of Paseo, Apache-2.0): the window's browser host kind.
import { describe, expect, test } from "vitest";
import { browserHostKind } from "./browser-host-kind";

describe("browserHostKind", () => {
  test("a development window names itself so the daemon prefers the installed window", () => {
    expect(browserHostKind(true)).toBe("desktop app (development)");
    expect(browserHostKind(false)).toBe("desktop app");
  });
});
