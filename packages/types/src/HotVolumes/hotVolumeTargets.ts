import { VOLUME_NAME_JSON_PATTERN } from "../Jobs/JobDefinition/args/volumes.js";

/**
 * The rules for where a hot-mounted volume appears inside an operation's
 * container, as the node enforces them, so a client can check a target before
 * sending it. A target is either a relative subpath under
 * {@link HOT_VOLUMES_ROOT} (`"datasets"`, `"models/v2"`) or an absolute path
 * anywhere else in the container (`"/home/data"`), which the volume is mounted
 * over, hiding what was there.
 *
 * These check the target as written. The node also checks where the path
 * really leads inside the running container, symlinks included, so a target
 * that passes here is still refused (HTTP 422) when the container's own files
 * lead it into a reserved root, or it meets a file instead of a directory.
 */

/** Where a volume with a relative target appears inside an operation's container. */
export const HOT_VOLUMES_ROOT = "/mnt/nosana/volumes";

/** Longest relative target the node accepts. */
export const HOT_VOLUME_RELATIVE_TARGET_MAX_LENGTH = 128;

/** Longest absolute target the node accepts. */
export const HOT_VOLUME_ABSOLUTE_TARGET_MAX_LENGTH = 1024;

/**
 * Container paths an absolute target may neither be, hold nor sit under: the
 * kernel filesystems the container runtime guards, and {@link HOT_VOLUMES_ROOT},
 * from which the node mounts volumes.
 */
export const HOT_VOLUME_RESERVED_ROOTS = ["/proc", "/sys", "/dev", HOT_VOLUMES_ROOT] as const;

const VOLUME_NAME_REGEX = new RegExp(VOLUME_NAME_JSON_PATTERN);

/** True when `target` is one the node accepts, relative or absolute. */
export function isValidHotVolumeTarget(value: unknown): value is string {
  return hotVolumeTargetProblem(value) === undefined;
}

/**
 * Why the node would refuse `value` as a target, in a sentence fit to show the
 * person who typed it, or `undefined` when it would accept it.
 */
export function hotVolumeTargetProblem(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length === 0) return "A target is required.";
  return isAbsoluteHotVolumeTarget(value) ? absoluteTargetProblem(value) : relativeTargetProblem(value);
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
function relativeTargetProblem(value: string): string | undefined {
  if (value.length > HOT_VOLUME_RELATIVE_TARGET_MAX_LENGTH) {
    return `A relative target is at most ${HOT_VOLUME_RELATIVE_TARGET_MAX_LENGTH} characters.`;
  }
  if (!value.split("/").every((segment) => VOLUME_NAME_REGEX.test(segment))) {
    return "A relative target is one or more names separated by \"/\", each of letters, digits, \".\", \"_\" or \"-\" and starting with a letter or digit.";
  }
  return undefined;
}

/**
 * A normalized absolute path (no `.`, `..`, empty segment, trailing slash or
 * control character) that is not `/` and overlaps none of
 * {@link HOT_VOLUME_RESERVED_ROOTS}.
 */
function absoluteTargetProblem(value: string): string | undefined {
  if (value === "/") return "A volume cannot be mounted over the container's root.";
  if (value.length > HOT_VOLUME_ABSOLUTE_TARGET_MAX_LENGTH) {
    return `An absolute target is at most ${HOT_VOLUME_ABSOLUTE_TARGET_MAX_LENGTH} characters.`;
  }
  if (value.endsWith("/") || !value.slice(1).split("/").every(isPlainPathSegment)) {
    return "An absolute target must be a plain path: no \".\", \"..\", empty segment, trailing \"/\" or control character.";
  }
  const reserved = HOT_VOLUME_RESERVED_ROOTS.find((root) => pathsOverlap(value, root));
  return reserved === undefined ? undefined : `A volume cannot be mounted on, over or under ${reserved}.`;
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
