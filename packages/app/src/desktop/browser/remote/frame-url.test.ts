// Added for Groupon Desk (fork of Paseo, Apache-2.0): every picture URL a viewer made is revoked, the previous one only after the next is on screen, the last one when the viewer leaves.
import { describe, expect, it } from "vitest";
import { createFrameUrlKeeper } from "./frame-url";

function fakeUrls() {
  let next = 0;
  const revoked: string[] = [];
  return {
    revoked,
    create: () => `blob:${(next += 1)}`,
    revoke: (url: string) => {
      revoked.push(url);
    },
  };
}

const blob = {} as Blob;

describe("createFrameUrlKeeper", () => {
  it("keeps the previous picture until the next one is shown", () => {
    const urls = fakeUrls();
    const keeper = createFrameUrlKeeper(urls);
    expect(keeper.show(blob)).toBe("blob:1");
    expect(keeper.show(blob)).toBe("blob:2");
    expect(urls.revoked).toEqual([]);
    keeper.shown();
    expect(urls.revoked).toEqual(["blob:1"]);
    keeper.shown();
    expect(urls.revoked).toEqual(["blob:1"]);
  });

  it("revokes a predecessor that was never confirmed when a third picture arrives", () => {
    const urls = fakeUrls();
    const keeper = createFrameUrlKeeper(urls);
    keeper.show(blob);
    keeper.show(blob);
    keeper.show(blob);
    expect(urls.revoked).toEqual(["blob:1"]);
  });

  it("revokes the last picture, and any pending predecessor, when the viewer leaves, once", () => {
    const urls = fakeUrls();
    const keeper = createFrameUrlKeeper(urls);
    keeper.show(blob);
    keeper.show(blob);
    keeper.dispose();
    expect(urls.revoked).toEqual(["blob:1", "blob:2"]);
    keeper.dispose();
    expect(urls.revoked).toEqual(["blob:1", "blob:2"]);
  });
});
