import type { tags } from "typia";

/** Maximum length of a volume name (fits safely inside Docker/Podman and filesystem limits). */
export const VOLUME_NAME_MAX_LENGTH = 64 as const;

/**
 * Docker/Podman-safe volume identifier: starts with an alphanumeric character
 * followed by alphanumerics, underscores, dots, or dashes. Disallows colons,
 * slashes, and whitespace so names cannot collide with cache key separators or
 * fail container runtime validation.
 */
export const VOLUME_NAME_JSON_PATTERN = "^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$" as const;

/**
 * Typia predicate for {@link VolumeName}. Kept free of typia calls so unit
 * tests can evaluate it directly.
 */
export const VOLUME_NAME_VALIDATE =
  `typeof $input === "string" && $input.length <= 64 && /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test($input)` as const;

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
    message: 'volume name must be 1-64 chars, start with an alphanumeric character, and contain only letters, digits, "_", ".", or "-"';
    schema: { pattern: typeof VOLUME_NAME_JSON_PATTERN; maxLength: typeof VOLUME_NAME_MAX_LENGTH };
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
 * Non-empty S3 bucket name with optional key prefix (`"my-bucket"`, `"my-bucket/checkpoints"`).
 * Rejects empty strings, leading/trailing whitespace, control characters, and slash-only paths.
 */
export const S3_VOLUME_BUCKET_JSON_PATTERN = "^/*[^/\\s\\x00-\\x1f](?:[^\\r\\n\\x00]*[^\\s\\x00-\\x1f])?$" as const;

/**
 * Typia predicate for {@link S3VolumeBucket}. Rejects leading/trailing whitespace,
 * control chars, `%%...%%` literals, slash-only paths, and `..` path traversal segments.
 */
export const S3_VOLUME_BUCKET_VALIDATE =
  `typeof $input === "string" && $input.length > 0 && $input === $input.trim() && !/[\\r\\n\\0\\t]/.test($input) && !/%%/.test($input) && (() => { const stripped = $input.replace(/^\\/+|\\/+$/g, ""); return stripped.length > 0 && !stripped.split("/").some((seg) => seg === ".."); })()` as const;

/**
 * Custom S3-compatible HTTP(S) endpoint URL (e.g. Cloudflare R2, MinIO, Storj).
 */
export const S3_ENDPOINT_URL_JSON_PATTERN = "^https?://[^\\s/@?#]+(?:/[^\\s?#]*)?$" as const;

/**
 * Typia predicate for {@link S3EndpointUrl}. Validates with `new URL()` and rejects
 * userinfo, query strings, fragments, whitespace/control chars, and `%%...%%` literals.
 */
export const S3_ENDPOINT_URL_VALIDATE =
  `typeof $input === "string" && $input === $input.trim() && !/[\\s\\0]/.test($input) && !/%%/.test($input) && /^https?:\\/\\//.test($input) && (() => { try { const u = new URL($input); return (u.protocol === "http:" || u.protocol === "https:") && u.hostname.length > 0 && !u.username && !u.password && !u.search && !u.hash; } catch { return false; } })()` as const;

/**
 * AWS S3 URI (`"s3://my-bucket"` or `"s3://my-bucket/prefix"`).
 */
export const S3_URI_JSON_PATTERN = "^s3://[^/\\s\\x00-\\x1f]+(?:/[^\\r\\n\\x00]*[^\\s\\x00-\\x1f])?$" as const;

/**
 * Typia predicate for {@link S3Uri}. Requires lowercase `s3://` with non-empty bucket
 * and rejects trailing whitespace, control chars, `%%...%%` literals, and `..` segments.
 */
export const S3_URI_VALIDATE =
  `typeof $input === "string" && $input === $input.trim() && !/[\\r\\n\\0\\t]/.test($input) && !/%%/.test($input) && $input.startsWith("s3://") && (() => { const rest = $input.slice(5); if (!rest || rest.startsWith("/")) return false; const stripped = rest.replace(/\\/+$/, ""); return stripped.length > 0 && !stripped.split("/").some((seg) => seg === ".."); })()` as const;

/**
 * Non-empty S3 credential or region string without leading/trailing whitespace,
 * control characters, or `%%...%%` interpolation literals.
 */
export const S3_CREDENTIAL_JSON_PATTERN = "^[^\\s\\x00-\\x1f](?:[^\\r\\n\\x00]*[^\\s\\x00-\\x1f])?$" as const;

export const S3_CREDENTIAL_VALIDATE =
  `typeof $input === "string" && $input.length > 0 && $input === $input.trim() && !/[\\r\\n\\0\\t]/.test($input) && !/%%/.test($input)` as const;

export const S3_REGION_JSON_PATTERN = "^[^\\s\\x00-\\x1f]+$" as const;

export const S3_REGION_VALIDATE =
  `typeof $input === "string" && $input.length > 0 && !/[\\s\\0]/.test($input) && !/%%/.test($input)` as const;

/** Non-empty credential string for S3 volume authentication. */
export type NonEmptyS3Credential = string &
  tags.TagBase<{
    kind: "s3Credential";
    target: "string";
    value: "s3Credential";
    validate: typeof S3_CREDENTIAL_VALIDATE;
    message: "S3 credential must be a non-empty string without leading/trailing whitespace, control characters, or interpolation literals";
    schema: { pattern: typeof S3_CREDENTIAL_JSON_PATTERN };
  }>;

/** Non-empty S3 region identifier (e.g. `"us-east-1"`, `"auto"`). */
export type S3Region = string &
  tags.TagBase<{
    kind: "s3Region";
    target: "string";
    value: "s3Region";
    validate: typeof S3_REGION_VALIDATE;
    message: "S3 region must be a non-empty string without whitespace or interpolation literals";
    schema: { pattern: typeof S3_REGION_JSON_PATTERN };
  }>;

/** Bucket name (and optional key prefix) for an S3-backed volume. */
export type S3VolumeBucket = string &
  tags.TagBase<{
    kind: "s3VolumeBucket";
    target: "string";
    value: "s3VolumeBucket";
    validate: typeof S3_VOLUME_BUCKET_VALIDATE;
    message: 'S3 volume bucket must be a non-empty bucket[/prefix] without leading/trailing whitespace, control characters, or ".." segments';
    schema: { pattern: typeof S3_VOLUME_BUCKET_JSON_PATTERN };
  }>;

/** Custom S3-compatible HTTP(S) endpoint URL. */
export type S3EndpointUrl = string &
  tags.TagBase<{
    kind: "s3EndpointUrl";
    target: "string";
    value: "s3EndpointUrl";
    validate: typeof S3_ENDPOINT_URL_VALIDATE;
    message: "S3 endpoint url must be a valid http:// or https:// URL without userinfo, query, or fragment";
    schema: { pattern: typeof S3_ENDPOINT_URL_JSON_PATTERN };
  }>;

/** `s3://bucket[/prefix]` URI for an AWS S3-backed volume. */
export type S3Uri = string &
  tags.TagBase<{
    kind: "s3Uri";
    target: "string";
    value: "s3Uri";
    validate: typeof S3_URI_VALIDATE;
    message: 'S3 URI must start with "s3://" followed by a bucket[/prefix] without ".." segments';
    schema: { pattern: typeof S3_URI_JSON_PATTERN };
  }>;

/** S3 credentials for an S3-backed volume definition. */
export type S3VolumeAuth = {
  REGION: S3Region;
  ACCESS_KEY_ID: NonEmptyS3Credential;
  SECRET_ACCESS_KEY: NonEmptyS3Credential;
};

/**
 * Local job-scoped volume declared under top-level `volumes`. Persists across
 * operations and mid-job definition updates and is removed when the job ends.
 */
export type LocalVolumeDefinition = {
  type: "local";
};

/**
 * S3-backed volume declared by bucket name (and optional prefix) with an
 * optional custom S3-compatible endpoint URL (e.g. Cloudflare R2, MinIO).
 */
export type S3VolumeWithBucket = {
  type: "s3";
  /** Bucket name with optional key prefix (e.g. `"my-bucket"` or `"my-bucket/checkpoints"`). */
  bucket: S3VolumeBucket;
  /** Optional custom S3-compatible endpoint URL. Omit for AWS S3. */
  url?: S3EndpointUrl;
  /** Set `true` when multiple nodes share this remote concurrently (shorter dir-cache TTL). */
  shared?: boolean;
  /** S3 credentials for the node's volume mount driver. */
  IAM: S3VolumeAuth;
};

/**
 * S3-backed volume declared by an `s3://bucket[/prefix]` URI for AWS S3.
 */
export type S3VolumeWithUri = {
  type: "s3";
  /** `s3://bucket[/prefix]` URI for AWS S3. */
  url: S3Uri;
  /** Set `true` when multiple nodes share this remote concurrently (shorter dir-cache TTL). */
  shared?: boolean;
  /** S3 credentials for the node's volume mount driver. */
  IAM: S3VolumeAuth;
};

/** Cloud-backed S3 volume declared under top-level `volumes`. */
export type S3VolumeDefinition = S3VolumeWithBucket | S3VolumeWithUri;

/**
 * Backing definition for a named volume declared under top-level `volumes`.
 * Discriminated on `type` so additional volume backends can extend this union.
 */
export type VolumeDefinition = LocalVolumeDefinition | S3VolumeDefinition;

/**
 * Optional top-level map of named volume definitions (`volumes.<name>`),
 * referenced by `name` from `container/run` `args.volumes`. Volume names not
 * listed here default to local job-scoped volumes.
 */
export type VolumeDefinitions = Record<
  string & tags.Pattern<typeof VOLUME_NAME_JSON_PATTERN>,
  VolumeDefinition
>;
