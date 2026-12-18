import { describe, expect, it } from "vitest";

import {
  DEFAULT_VOLUME_TARGET_ROOT,
  VOLUME_TARGET_RESERVED_ROOTS,
  defaultVolumeTarget,
  isValidVolumeTarget,
  volumeTargetProblem,
  volumeTargetsOverlap,
} from "../volumeTargets.js";

describe("isValidVolumeTarget", () => {
  it("accepts absolute paths outside the reserved roots", () => {
    for (const valid of [
      "/home",
      "/home/user/data",
      "/data with space",
      "/opt/a.b-c_d",
      "/mnt",
      "/mnt/nosana/volumes/checkpoints",
      "/procfs",
    ]) {
      expect(isValidVolumeTarget(valid)).toBe(true);
    }
  });

  it("rejects paths the node refuses", () => {
    for (const invalid of [
      "",
      "datasets",
      "models/v2",
      "/",
      "/home/",
      "//home",
      "/home/../etc",
      "/home/./data",
      "/home/tab\tname",
      "/proc",
      "/proc/sys",
      "/sys/fs",
      "/dev",
      "/dev/shm",
      `/${"a".repeat(1024)}`,
    ]) {
      expect(isValidVolumeTarget(invalid)).toBe(false);
    }
  });

  it("rejects anything but a string", () => {
    expect(isValidVolumeTarget(undefined)).toBe(false);
    expect(isValidVolumeTarget(42)).toBe(false);
  });
});

describe("volumeTargetProblem", () => {
  it("has no problem with a target the node accepts", () => {
    expect(volumeTargetProblem("/home/data")).toBeUndefined();
  });

  it("names the reserved root a target overlaps", () => {
    expect(volumeTargetProblem("/proc/sys")).toBe("A volume cannot be mounted on, over or under /proc.");
    expect(volumeTargetProblem("/dev")).toBe("A volume cannot be mounted on, over or under /dev.");
  });

  it("says why any other target is refused", () => {
    expect(volumeTargetProblem("")).toBe("A target is required.");
    expect(volumeTargetProblem(undefined)).toBe("A target is required.");
    expect(volumeTargetProblem("datasets")).toBe("A target must be an absolute path, such as /home/data.");
    expect(volumeTargetProblem("/")).toBe("A volume cannot be mounted over the container's root.");
    expect(volumeTargetProblem("/home/../etc")).toMatch(/plain path/);
    expect(volumeTargetProblem(`/${"a".repeat(1024)}`)).toMatch(/at most 1024/);
  });

  it("reserves the kernel filesystems, as the node does", () => {
    expect(VOLUME_TARGET_RESERVED_ROOTS).toEqual(["/proc", "/sys", "/dev"]);
  });
});

describe("defaultVolumeTarget", () => {
  it("places the volume under the default root by its name", () => {
    expect(defaultVolumeTarget("checkpoints")).toBe(`${DEFAULT_VOLUME_TARGET_ROOT}/checkpoints`);
    expect(isValidVolumeTarget(defaultVolumeTarget("checkpoints"))).toBe(true);
  });
});

describe("volumeTargetsOverlap", () => {
  it("finds targets on the same path or nested, without false positives on shared prefixes", () => {
    expect(volumeTargetsOverlap("/home/data", "/home/data")).toBe(true);
    expect(volumeTargetsOverlap("/home/data", "/home/data/sub")).toBe(true);
    expect(volumeTargetsOverlap("/home/data/sub", "/home/data")).toBe(true);
    expect(volumeTargetsOverlap("/home/data", "/home/datasets")).toBe(false);
  });
});
