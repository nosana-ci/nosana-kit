import { VOLUME_NAME_JSON_PATTERN } from "../Jobs/JobDefinition/args/volumes.js";

/**
 * The rules for where a hot-mounted volume appears inside an operation's
 * container, as the node enforces them, so a client can check a target before
 * sending it. A target is either a relative subpath under
 * {@link HOT_VOLUMES_ROOT} (`"datasets"`, `"models/v2"`) or an absolute path
 * anywhere else in the container (`"/home/data"`), which the volume is mounted
 * over, hiding what was there.
 */

/** Where a volume with a relative target appears inside an operation's container. */
export const HOT_VOLUMES_ROOT = "/mnt/nosana/volumes";

/** Longest relative target the node accepts. */
export const HOT_VOLUME_RELATIVE_TARGET_MAX_LENGTH = 128;

/** Longest absolute target the node accepts. */
export const HOT_VOLUME_ABSOLUTE_TARGET_MAX_LENGTH = 1024;

/** Kernel filesystems a volume may not be mounted on, or under. */
const RESERVED_CONTAINER_PATHS = ["/proc", "/sys", "/dev"] as const;

const VOLUME_NAME_REGEX = new RegExp(VOLUME_NAME_JSON_PATTERN);

/** True when `target` is one the node accepts, relative or absolute. */
export function isValidHotVolumeTarget(value: unknown): value is string {
  if (typeof value !== "string") return false;
  return isAbsoluteHotVolumeTarget(value) ? isValidAbsoluteTarget(value) : isValidRelativeTarget(value);
}

/** True when `target` names a path anywhere in the container rather than under {@link HOT_VOLUMES_ROOT}. */
export function isAbsoluteHotVolumeTarget(target: string): boolean {
  return target.startsWith("/");
}

/** The path inside the operation's container where the volume for `target` appears. */
export function hotVolumeContainerPath(target: string): string {
  return isAbsoluteHotVolumeTarget(target) ? target : `${HOT_VOLUMES_ROOT}/${target}`;
}

/**
 * True when two targets in the same operation would land on the same path or
 * one inside the other, which the node refuses. Compares where they appear, so
 * `"data"` and `"/mnt/nosana/volumes/data"` would overlap (though the latter
 * is not a valid target).
 */
export function hotVolumeTargetsOverlap(a: string, b: string): boolean {
  return pathsOverlap(hotVolumeContainerPath(a), hotVolumeContainerPath(b));
}

/** A subpath of volume-name segments (`"models/v2"`): no `.`, `..`, empty segment or edge slash. */
function isValidRelativeTarget(value: string): boolean {
  if (value.length === 0 || value.length > HOT_VOLUME_RELATIVE_TARGET_MAX_LENGTH) return false;
  return value.split("/").every((segment) => VOLUME_NAME_REGEX.test(segment));
}

/**
 * A normalized absolute path (no `.`, `..`, empty segment, trailing slash or
 * control character) that is not `/`, not on or under `/proc`, `/sys` or
 * `/dev`, and neither holds nor sits under {@link HOT_VOLUMES_ROOT}, from
 * which the node mounts it.
 */
function isValidAbsoluteTarget(value: string): boolean {
  if (value === "/" || value.length > HOT_VOLUME_ABSOLUTE_TARGET_MAX_LENGTH || value.endsWith("/")) {
    return false;
  }
  if (!value.slice(1).split("/").every(isPlainPathSegment)) return false;
  if (pathsOverlap(value, HOT_VOLUMES_ROOT)) return false;
  return !RESERVED_CONTAINER_PATHS.some((reserved) => value === reserved || value.startsWith(`${reserved}/`));
}

function isPlainPathSegment(segment: string): boolean {
  if (segment === "" || segment === "." || segment === "..") return false;
  return [...segment].every((char) => {
    const code = char.charCodeAt(0);
    return code >= 0x20 && code !== 0x7f;
  });
}

function pathsOverlap(a: string, b: string): boolean {
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}
