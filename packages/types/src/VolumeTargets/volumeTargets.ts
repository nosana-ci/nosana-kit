/**
 * The rules for where a cloud volume appears inside an operation's container,
 * as the node enforces them, so a client can check a target before sending it.
 * A target is an absolute path in the container (`"/home/data"`); the volume
 * is mounted over it, hiding what was there.
 *
 * These check the target as written. When a volume is mounted into a running
 * container, the node also checks where the path really leads there, symlinks
 * included, so a target that passes here is still refused (HTTP 422) when the
 * container's own files lead it into a reserved root, or it meets a file
 * instead of a directory.
 */

/** Where a volume is mounted when no target is given: `<root>/<volume name>`. */
export const DEFAULT_VOLUME_TARGET_ROOT = "/mnt/nosana/volumes";

/** Longest target the node accepts. */
export const VOLUME_TARGET_MAX_LENGTH = 1024;

/**
 * Container paths a target may neither be, hold nor sit under: the kernel
 * filesystems the container runtime guards.
 */
export const VOLUME_TARGET_RESERVED_ROOTS = ["/proc", "/sys", "/dev"] as const;

/** The target of a volume named `volumeName` when none is given. */
export function defaultVolumeTarget(volumeName: string): string {
  return `${DEFAULT_VOLUME_TARGET_ROOT}/${volumeName}`;
}

/** True when `value` is a target the node accepts. */
export function isValidVolumeTarget(value: unknown): value is string {
  return volumeTargetProblem(value) === undefined;
}

/**
 * Why the node would refuse `value` as a target, in a sentence fit to show the
 * person who typed it, or `undefined` when it would accept it.
 */
export function volumeTargetProblem(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length === 0) return "A target is required.";
  if (!value.startsWith("/")) return "A target must be an absolute path, such as /home/data.";
  if (value === "/") return "A volume cannot be mounted over the container's root.";
  if (value.length > VOLUME_TARGET_MAX_LENGTH) {
    return `A target is at most ${VOLUME_TARGET_MAX_LENGTH} characters.`;
  }
  if (value.endsWith("/") || !value.slice(1).split("/").every(isPlainPathSegment)) {
    return "A target must be a plain path: no \".\", \"..\", empty segment, trailing \"/\" or control character.";
  }
  const reserved = VOLUME_TARGET_RESERVED_ROOTS.find((root) => volumeTargetsOverlap(value, root));
  return reserved === undefined ? undefined : `A volume cannot be mounted on, over or under ${reserved}.`;
}

/**
 * True when two targets in the same operation would land on the same path or
 * one inside the other, which the node refuses.
 */
export function volumeTargetsOverlap(a: string, b: string): boolean {
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}

function isPlainPathSegment(segment: string): boolean {
  if (segment === "" || segment === "." || segment === "..") return false;
  return [...segment].every((char) => {
    const code = char.charCodeAt(0);
    return code >= 0x20 && code !== 0x7f;
  });
}
