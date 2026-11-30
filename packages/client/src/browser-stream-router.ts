// Added for Groupon Desk (fork of Paseo, Apache-2.0): routes a daemon-hosted browser tab's picture frames (binary opcode 0x20) to the stream that subscribed to its slot.
import type {
  BrowserFrameHeader,
  BrowserStreamFrame,
} from "@getpaseo/protocol/binary-frames/index";

export interface BrowserStreamEvent {
  browserId: string;
  subscriptionId: string;
  header: BrowserFrameHeader;
  /** The picture's bytes in the header's format; a view into the socket's frame, copy to keep. */
  image: Uint8Array;
}

export class BrowserStreamRouter {
  private readonly slots = new Map<
    number,
    Set<{
      subscriptionId: string;
      browserId: string;
      receive: (event: BrowserStreamEvent) => void;
    }>
  >();

  attach(
    subscriptionId: string,
    browserId: string,
    slot: number,
    receive: (event: BrowserStreamEvent) => void,
  ): () => void {
    const registration = { subscriptionId, browserId, receive };
    const registrations = this.slots.get(slot) ?? new Set();
    registrations.add(registration);
    this.slots.set(slot, registrations);
    return () => {
      registrations.delete(registration);
      if (registrations.size === 0) this.slots.delete(slot);
    };
  }

  clearSlots(): void {
    this.slots.clear();
  }

  handleFrame(frame: BrowserStreamFrame): void {
    const registrations = this.slots.get(frame.slot);
    if (!registrations) return;
    for (const registration of registrations) {
      registration.receive({
        subscriptionId: registration.subscriptionId,
        browserId: registration.browserId,
        header: frame.header,
        image: frame.image,
      });
    }
  }
}
