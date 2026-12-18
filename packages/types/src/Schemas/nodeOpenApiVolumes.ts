import { HOT_VOLUME_ABSOLUTE_TARGET_MAX_LENGTH } from "../HotVolumes/hotVolumeTargets.js";
import { ref, type OpenApiSchema as Schema } from "./nodeOpenApiSchemas.js";

const TARGET_DESCRIPTION =
  "Where the operation sees the volume: a relative subpath under `/mnt/nosana/volumes`, or an absolute path elsewhere in the container (not `/`, and not on, over or under `/proc`, `/sys`, `/dev` or `/mnt/nosana/volumes`, also where the container's own symlinks lead), mounted over whatever is there. See `hotVolumeTargetProblem`.";

type Parameter = { name: string; in: "path" | "query"; required?: boolean; description: string; schema: Schema };
type Response = { description: string; content?: Record<string, { schema: Schema }> };
type Operation = {
  operationId: string;
  tags: string[];
  summary: string;
  description: string;
  parameters: Parameter[];
  requestBody?: { required: true; content: { "application/json": { schema: Schema } } };
  responses: Record<string, Response>;
  security?: Array<Record<string, string[]>>;
};

const json = (description: string, schema: Schema): Response => ({ description, content: { "application/json": { schema } } });
const err = (description: string): Response => json(description, ref("NodeError"));

const OWNER = [{ NosanaAuthorization: [] }];
const UNAUTHORIZED = err("The authorization header is missing, invalid, or not signed by the job's owner.");
const NOT_APPLIED = err("The node could not apply the change.");
const NO_VOLUMES_JOB = err("No active job, or the named volume is not mounted.");
const NO_VOLUMES_PROVIDER = err("Dynamic volume provider is not available on this node.");
const volumeName: Parameter = {
  name: "name",
  in: "path",
  required: true,
  description: "Logical volume name.",
  schema: ref("VolumeName"),
};

/** Component schemas for dynamic Job-API cloud volumes (credentials are never returned). */
export const nodeVolumeSchemas: Record<string, Schema> = {
  S3VolumeDefinition: {
    description: "Cloud-backed S3 volume definition (bucket with optional endpoint URL, or AWS `s3://` URI).",
    oneOf: [ref("S3VolumeWithBucket"), ref("S3VolumeWithUri")],
  },
  MountedVolumeOpView: {
    type: "object",
    description: "One operation's view of an active hot-mounted cloud volume.",
    required: ["id", "target", "path", "readonly"],
    properties: {
      id: { type: "string", description: "Operation id receiving the mount." },
      target: { type: "string", description: TARGET_DESCRIPTION },
      path: { type: "string", description: "Absolute mount path inside the container (e.g. `/mnt/nosana/volumes/data` for target `data`, `/home/data` for target `/home/data`)." },
      readonly: { type: "boolean", description: "Whether the mount is read-only inside this operation." },
    },
  },
  MountedVolumeView: {
    type: "object",
    description: "Active mounted cloud volume (credentials are never returned).",
    required: ["name", "type", "ops"],
    properties: {
      name: ref("VolumeName"),
      type: { type: "string", const: "s3" },
      mountedAt: { type: "string", format: "date-time", description: "ISO 8601 UTC timestamp when the volume was mounted." },
      ops: { type: "array", items: ref("MountedVolumeOpView") },
    },
  },
  MountedVolumesResponse: {
    type: "object",
    required: ["volumes"],
    properties: { volumes: { type: "array", items: ref("MountedVolumeView") } },
  },
  MountVolumeOpRequest: {
    type: "object",
    description: "Per-op attachment entry when hot-mounting a volume.",
    required: ["id"],
    properties: {
      id: { type: "string", minLength: 1, description: "ID of a `container/run` operation in the active job definition." },
      target: {
        type: "string",
        minLength: 1,
        maxLength: HOT_VOLUME_ABSOLUTE_TARGET_MAX_LENGTH,
        description: `${TARGET_DESCRIPTION} Defaults to the volume name. Relative targets are at most 128 characters.`,
      },
      readonly: { type: "boolean", description: "Mount read-only inside this operation when `true` (defaults to `false`)." },
    },
  },
  MountVolumeRequest: {
    type: "object",
    description: "Payload to hot-mount an S3 volume into one or more operations of a running job.",
    required: ["name", "volume", "ops"],
    properties: {
      name: ref("VolumeName"),
      volume: ref("S3VolumeDefinition"),
      ops: { type: "array", minItems: 1, items: ref("MountVolumeOpRequest") },
    },
  },
  MountVolumeResponse: {
    type: "object",
    required: ["volume"],
    properties: { volume: ref("MountedVolumeView") },
  },
  UnmountVolumeResponse: {
    type: "object",
    required: ["unmounted", "name", "flushed"],
    properties: {
      unmounted: { type: "boolean", const: true },
      name: ref("VolumeName"),
      flushed: { type: "boolean", description: "Whether pending VFS cache writes were flushed cleanly before unmount." },
      flushError: { type: "string", description: "Present when the unmount proceeded after a flush failure." },
    },
  },
};

/** Dynamic volume routes served flat on the job runtime sidecar (`/volumes`, `/volumes/{name}`). */
export const nodeVolumePaths: Record<string, Partial<Record<"get" | "post" | "delete", Operation>>> = {
  "/volumes": {
    get: {
      operationId: "listJobVolumes",
      tags: ["Volumes"],
      summary: "List mounted volumes",
      description: "Lists cloud volumes currently mounted on the job's runtime sidecar. Served only on the job runtime sidecar, not under `/job/{job}`.",
      parameters: [],
      responses: {
        "200": json("Mounted volumes.", ref("MountedVolumesResponse")),
        "401": UNAUTHORIZED,
        "404": NO_VOLUMES_JOB,
        "502": NOT_APPLIED,
        "503": NO_VOLUMES_PROVIDER,
      },
      security: OWNER,
    },
    post: {
      operationId: "mountJobVolume",
      tags: ["Volumes"],
      summary: "Hot-mount a cloud volume",
      description:
        "Dynamically mounts an S3 volume into one or more `container/run` operations, under `/mnt/nosana/volumes` or at an absolute path in each. Returns `201` when newly mounted and `200` on an idempotent retry with identical configuration. Served only on the job runtime sidecar.",
      parameters: [],
      requestBody: { required: true, content: { "application/json": { schema: ref("MountVolumeRequest") } } },
      responses: {
        "200": json("Volume was already mounted with an identical configuration.", ref("MountVolumeResponse")),
        "201": json("Volume mounted.", ref("MountVolumeResponse")),
        "400": err("Invalid volume name, S3 definition, or op targeting."),
        "401": UNAUTHORIZED,
        "404": NO_VOLUMES_JOB,
        "409": err("Volume name or op target conflicts with an existing mount, or job definition is not set yet."),
        "422": err("The volume mount driver could not verify or mount the S3 source."),
        "429": err("Per-job dynamic volume limit reached."),
        "501": err("Host lacks mount propagation required for hot-swappable volumes."),
        "502": NOT_APPLIED,
        "503": NO_VOLUMES_PROVIDER,
      },
      security: OWNER,
    },
  },
  "/volumes/{name}": {
    delete: {
      operationId: "unmountJobVolume",
      tags: ["Volumes"],
      summary: "Unmount a cloud volume",
      description: "Flushes pending VFS cache writes and unmounts a dynamic cloud volume from the job's containers. Served only on the job runtime sidecar.",
      parameters: [volumeName],
      responses: {
        "200": json("Volume unmounted.", ref("UnmountVolumeResponse")),
        "400": err("Invalid volume name."),
        "401": UNAUTHORIZED,
        "404": NO_VOLUMES_JOB,
        "501": err("Host lacks mount propagation required for hot-swappable volumes."),
        "502": NOT_APPLIED,
        "503": NO_VOLUMES_PROVIDER,
      },
      security: OWNER,
    },
  },
};
