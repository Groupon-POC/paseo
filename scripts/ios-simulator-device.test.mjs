// Added for Groupon Desk (fork of Paseo, Apache-2.0): the iOS simulator service's device choice.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pickSimulatorDevice } from "./ios-simulator-device.mjs";

const IOS_17_2 = {
  platform: "iOS",
  version: "17.2",
  identifier: "com.apple.CoreSimulator.SimRuntime.iOS-17-2",
  isAvailable: true,
  supportedDeviceTypes: [
    { name: "iPhone 15 Pro", identifier: "com.apple.CoreSimulator.SimDeviceType.iPhone-15-Pro" },
    { name: "iPhone 15", identifier: "com.apple.CoreSimulator.SimDeviceType.iPhone-15" },
    { name: "iPhone 12 Pro", identifier: "com.apple.CoreSimulator.SimDeviceType.iPhone-12-Pro" },
    {
      name: "iPhone SE (3rd generation)",
      identifier: "com.apple.CoreSimulator.SimDeviceType.iPhone-SE-3rd-generation",
    },
  ],
};

const IOS_18_4 = {
  platform: "iOS",
  version: "18.4",
  identifier: "com.apple.CoreSimulator.SimRuntime.iOS-18-4",
  isAvailable: true,
  supportedDeviceTypes: [
    { name: "iPhone 16 Pro", identifier: "com.apple.CoreSimulator.SimDeviceType.iPhone-16-Pro" },
    ...IOS_17_2.supportedDeviceTypes,
  ],
};

const WATCH = {
  platform: "watchOS",
  version: "26.0",
  identifier: "com.apple.CoreSimulator.SimRuntime.watchOS-26-0",
  isAvailable: true,
  supportedDeviceTypes: [{ name: "Apple Watch Ultra", identifier: "watch" }],
};

test("the preferred iPhone when the newest iOS runtime supports it", () => {
  assert.deepEqual(pickSimulatorDevice([IOS_17_2, IOS_18_4], "iPhone 16 Pro"), {
    deviceType: "com.apple.CoreSimulator.SimDeviceType.iPhone-16-Pro",
    runtime: "com.apple.CoreSimulator.SimRuntime.iOS-18-4",
  });
});

test("the newest Pro of the runtime when it does not support the preferred iPhone", () => {
  // Xcode 27 with only an iOS 17 runtime: "iPhone 16 Pro" is installed but cannot boot.
  assert.deepEqual(pickSimulatorDevice([IOS_17_2], "iPhone 16 Pro"), {
    deviceType: "com.apple.CoreSimulator.SimDeviceType.iPhone-15-Pro",
    runtime: "com.apple.CoreSimulator.SimRuntime.iOS-17-2",
  });
});

test("the newest runtime by version, not by list order, and never another platform's", () => {
  assert.equal(
    pickSimulatorDevice([WATCH, IOS_18_4, IOS_17_2], "iPhone 16 Pro").runtime,
    "com.apple.CoreSimulator.SimRuntime.iOS-18-4",
  );
});

test("a device-specific runtime of the same version does not take the iPhone's place", () => {
  // Xcode 27.2 installs iOS-27-2 and iOS-27-2-iPhone19-4, both version 27.2; the second boots
  // only "iPhone Duo".
  const deviceOnly = {
    ...IOS_18_4,
    identifier: "com.apple.CoreSimulator.SimRuntime.iOS-18-4-iPhone19-4",
    supportedDeviceTypes: [{ name: "iPhone Duo", identifier: "duo" }],
  };
  assert.deepEqual(pickSimulatorDevice([deviceOnly, IOS_18_4], "iPhone 16 Pro"), {
    deviceType: "com.apple.CoreSimulator.SimDeviceType.iPhone-16-Pro",
    runtime: "com.apple.CoreSimulator.SimRuntime.iOS-18-4",
  });
  assert.deepEqual(pickSimulatorDevice([deviceOnly, IOS_18_4], "iPhone 99 Pro"), {
    deviceType: "com.apple.CoreSimulator.SimDeviceType.iPhone-16-Pro",
    runtime: "com.apple.CoreSimulator.SimRuntime.iOS-18-4",
  });
});

test("an unavailable runtime is skipped", () => {
  assert.equal(
    pickSimulatorDevice([{ ...IOS_18_4, isAvailable: false }, IOS_17_2], "iPhone 16 Pro").runtime,
    "com.apple.CoreSimulator.SimRuntime.iOS-17-2",
  );
});

test("any iPhone when the runtime lists no Pro", () => {
  const runtime = {
    ...IOS_17_2,
    supportedDeviceTypes: IOS_17_2.supportedDeviceTypes.filter(
      (type) => !type.name.endsWith("Pro"),
    ),
  };
  assert.equal(
    pickSimulatorDevice([runtime], "iPhone 16 Pro").deviceType,
    "com.apple.CoreSimulator.SimDeviceType.iPhone-15",
  );
});

test("says what is missing when no iOS runtime or no iPhone is there", () => {
  assert.throws(() => pickSimulatorDevice([WATCH], "iPhone 16 Pro"), /No iOS simulator runtime/);
  assert.throws(
    () => pickSimulatorDevice([{ ...IOS_17_2, supportedDeviceTypes: [] }], "iPhone 16 Pro"),
    /No iOS simulator runtime supports an iPhone/,
  );
});
