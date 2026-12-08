// Added for Groupon Desk (fork of Paseo, Apache-2.0): which iPhone the iOS simulator service creates.

/**
 * The device type and runtime for `xcrun simctl create`, from `simctl list runtimes -j`.
 *
 * Xcode installs device types its simulator runtimes may not support: Xcode 27 with only an
 * iOS 17 runtime lists "iPhone 16 Pro", and `simctl create` refuses it ("Could not find an
 * available runtime"). Xcode 27.2 also installs a device-specific runtime of the same version
 * (`iOS-27-2-iPhone19-4`, "iPhone Duo" only). So the type comes from the runtimes' own lists,
 * newest runtime first: the preferred iPhone, else the newest numbered Pro, else a numbered
 * iPhone, else any iPhone.
 */
export function pickSimulatorDevice(runtimes, preferredName) {
  const ios = runtimes
    .filter((entry) => entry.platform === "iOS" && entry.isAvailable !== false)
    .sort((left, right) => compareVersions(right.version, left.version));
  if (ios.length === 0) throw new Error("No iOS simulator runtime is installed.");
  const choosers = [
    (types) => types.find((type) => type.name === preferredName),
    newestPro,
    (types) => types.find((type) => /^iPhone \d/.test(type.name)),
    (types) => types.find((type) => /^iPhone\b/.test(type.name)),
  ];
  for (const choose of choosers) {
    for (const runtime of ios) {
      const pick = choose(runtime.supportedDeviceTypes ?? []);
      if (pick) return { deviceType: pick.identifier, runtime: runtime.identifier };
    }
  }
  throw new Error("No iOS simulator runtime supports an iPhone.");
}

function newestPro(types) {
  return types
    .map((type) => ({ type, model: Number(/^iPhone (\d+) Pro$/.exec(type.name)?.[1]) }))
    .filter((entry) => entry.model > 0)
    .sort((left, right) => right.model - left.model)[0]?.type;
}

function compareVersions(left, right) {
  const a = String(left).split(".").map(Number);
  const b = String(right).split(".").map(Number);
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}
