import { describe, expect, it } from "vitest";

import {
  HOT_VOLUMES_ROOT,
  hotVolumeContainerPath,
  hotVolumeTargetsOverlap,
  isAbsoluteHotVolumeTarget,
  isValidHotVolumeTarget,
} from "../hotVolumeTargets.js";

describe("isValidHotVolumeTarget", () => {
  it("accepts relative subpaths of volume-name segments", () => {
    for (const valid of ["datasets", "models/v2", "a.b_c-d", "x".repeat(63)]) {
      expect(isValidHotVolumeTarget(valid)).toBe(true);
    }
  });

  it("rejects relative subpaths the node refuses", () => {
    for (const invalid of ["", "datasets/", "a//b", "./a", "a/../b", ".hidden", "a b", "x".repeat(64), `${"a/".repeat(64)}a`]) {
      expect(isValidHotVolumeTarget(invalid)).toBe(false);
    }
  });

  it("accepts absolute paths outside the reserved ones", () => {
    for (const valid of ["/home", "/home/user/data", "/data with space", "/opt/a.b-c_d", "/mnt/other", "/procfs"]) {
      expect(isValidHotVolumeTarget(valid)).toBe(true);
    }
  });

  it("rejects absolute paths the node refuses", () => {
    for (const invalid of [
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
      "/mnt",
      "/mnt/nosana",
      HOT_VOLUMES_ROOT,
      `${HOT_VOLUMES_ROOT}/data`,
      `/${"a".repeat(1024)}`,
    ]) {
      expect(isValidHotVolumeTarget(invalid)).toBe(false);
    }
  });

  it("rejects anything but a string", () => {
    expect(isValidHotVolumeTarget(undefined)).toBe(false);
    expect(isValidHotVolumeTarget(42)).toBe(false);
  });
});

describe("hotVolumeContainerPath", () => {
  it("places relative targets under the hot volumes root and keeps absolute ones", () => {
    expect(hotVolumeContainerPath("models/v2")).toBe("/mnt/nosana/volumes/models/v2");
    expect(hotVolumeContainerPath("/home/data")).toBe("/home/data");
    expect(isAbsoluteHotVolumeTarget("/home/data")).toBe(true);
    expect(isAbsoluteHotVolumeTarget("home/data")).toBe(false);
  });
});

describe("hotVolumeTargetsOverlap", () => {
  it("finds targets on the same path or nested, without false positives on shared prefixes", () => {
    expect(hotVolumeTargetsOverlap("/home/data", "/home/data")).toBe(true);
    expect(hotVolumeTargetsOverlap("/home/data", "/home/data/sub")).toBe(true);
    expect(hotVolumeTargetsOverlap("models", "models/v2")).toBe(true);
    expect(hotVolumeTargetsOverlap("/home/data", "/home/datasets")).toBe(false);
    expect(hotVolumeTargetsOverlap("datasets", "/home/datasets")).toBe(false);
  });
});
