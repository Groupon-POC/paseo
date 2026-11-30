// Added for Groupon Desk (fork of Paseo, Apache-2.0): the object URLs a viewer's picture element shows, one live at a time; the previous one is revoked once the next is on screen, the last when the viewer leaves.
export interface FrameUrlKeeper {
  /** A URL for the next picture; the one before it stays valid until `shown()`. */
  show(blob: Blob): string;
  /** The picture from the last `show()` is on screen: its predecessor can go. */
  shown(): void;
  /** The viewer leaves: nothing stays allocated. */
  dispose(): void;
}

export function createFrameUrlKeeper(urls: {
  create(blob: Blob): string;
  revoke(url: string): void;
}): FrameUrlKeeper {
  let current: string | null = null;
  let previous: string | null = null;
  const revokePrevious = () => {
    if (previous !== null) urls.revoke(previous);
    previous = null;
  };
  return {
    show(blob) {
      revokePrevious();
      previous = current;
      current = urls.create(blob);
      return current;
    },
    shown: revokePrevious,
    dispose() {
      revokePrevious();
      if (current !== null) urls.revoke(current);
      current = null;
    },
  };
}
