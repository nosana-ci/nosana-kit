import type { tags } from "typia";

/**
 * Docker/Podman-safe volume identifier: starts with an alphanumeric character
 * followed by alphanumerics, underscores, dots, or dashes. Disallows colons,
 * slashes, and whitespace so names cannot collide with cache key separators or
 * fail container runtime validation.
 */
export const VOLUME_NAME_JSON_PATTERN = "^[a-zA-Z0-9][a-zA-Z0-9_.-]*$" as const;

/**
 * Typia predicate for {@link VolumeName}. Kept free of typia calls so unit
 * tests can evaluate it directly.
 */
export const VOLUME_NAME_VALIDATE =
  `typeof $input === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test($input)` as const;

/**
 * Non-empty absolute mount path inside the container (must start with `/` and
 * cannot target root `/` itself).
 */
export const VOLUME_DEST_JSON_PATTERN = "^/.+" as const;

/**
 * Typia predicate for {@link VolumeDest}. Kept free of typia calls so unit
 * tests can evaluate it directly.
 */
export const VOLUME_DEST_VALIDATE =
  `typeof $input === "string" && /^\\/[^\\0]+$/.test($input)` as const;

/**
 * Safe volume identifier (`"model-cache"`, `"shared_data"`, `"v1.0"`).
 */
export type VolumeName = string &
  tags.TagBase<{
    kind: "volumeName";
    target: "string";
    value: "volumeName";
    validate: typeof VOLUME_NAME_VALIDATE;
    message: 'volume name must start with an alphanumeric character and contain only letters, digits, "_", ".", or "-"';
    schema: { pattern: typeof VOLUME_NAME_JSON_PATTERN };
  }>;

/**
 * Absolute destination path inside the container (`"/cache"`, `"/data/models"`).
 */
export type VolumeDest = string &
  tags.TagBase<{
    kind: "volumeDest";
    target: "string";
    value: "volumeDest";
    validate: typeof VOLUME_DEST_VALIDATE;
    message: 'volume dest must be a non-root absolute path starting with "/"';
    schema: { pattern: typeof VOLUME_DEST_JSON_PATTERN };
  }>;

/**
 * A named volume mounted into a `container/run` operation. Operations
 * referencing the same `name` share the same underlying job-scoped volume
 * without needing a separate `container/create-volume` operation; the volume
 * persists across operations and mid-job definition updates and is removed
 * when the job ends.
 */
export type Volume = {
  /** Volume name shared across operations. */
  name: VolumeName;
  /** Absolute mount path inside the container. */
  dest: VolumeDest;
  /** Mount read-only when `true`. Defaults to `false` (read-write). */
  readonly?: boolean;
};

/**
 * Local job-scoped volume declared under top-level `volumes`. Persists across
 * operations and mid-job definition updates and is removed when the job ends.
 */
export type LocalVolumeDefinition = {
  type: "local";
};

/**
 * Backing definition for a named volume declared under top-level `volumes`.
 * Discriminated on `type` so additional volume backends can extend this union.
 */
export type VolumeDefinition = LocalVolumeDefinition;

/**
 * Optional top-level map of named volume definitions (`volumes.<name>`),
 * referenced by `name` from `container/run` `args.volumes`. Volume names not
 * listed here default to local job-scoped volumes.
 */
export type VolumeDefinitions = Record<
  string & tags.Pattern<typeof VOLUME_NAME_JSON_PATTERN>,
  VolumeDefinition
>;
