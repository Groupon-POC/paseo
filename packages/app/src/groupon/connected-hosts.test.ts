// Added for Groupon Desk (fork of Paseo, Apache-2.0): only an online connection counts as connected for the sidebar's status dots.
import { describe, expect, it } from "vitest";
import { connectedServerIdsOf } from "./connected-hosts";

describe("connectedServerIdsOf", () => {
  it("keeps only the hosts whose connection is online", () => {
    const statuses = new Map([
      ["mac-studio", "online"],
      ["factory-01", "connecting"],
      ["mac-mini", "offline"],
      ["air", "error"],
      ["new", "idle"],
    ] as const);

    expect([...connectedServerIdsOf(statuses)]).toEqual(["mac-studio"]);
  });
});
