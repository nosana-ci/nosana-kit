import { VOLUME_TARGET_MAX_LENGTH } from "../VolumeTargets/volumeTargets.js";
import { ref, type OpenApiSchema as Schema } from "./nodeOpenApiSchemas.js";

const TARGET_DESCRIPTION =
  "Absolute path in the operation's container where it sees the volume, mounted over whatever is there: not `/`, and not on, over or under `/proc`, `/sys` or `/dev`, also where the container's own symlinks lead. See `volumeTargetProblem`.";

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
    description: "One operation's view of a mounted cloud volume.",
    required: ["id", "target", "readonly"],
    properties: {
      id: { type: "string", description: "Operation id receiving the mount." },
      target: { type: "string", description: TARGET_DESCRIPTION },
      readonly: { type: "boolean", description: "Whether the mount is read-only inside this operation." },
    },
  },
  MountedVolumeView: {
    type: "object",
    description: "A cloud volume mounted in the job, from its job definition or through this API (credentials are never returned).",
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
    description: "Where one operation sees a volume mounted through this API.",
    required: ["id"],
    properties: {
      id: { type: "string", minLength: 1, description: "ID of a `container/run` operation in the active job definition." },
      target: {
        type: "string",
        minLength: 1,
        maxLength: VOLUME_TARGET_MAX_LENGTH,
        description: `${TARGET_DESCRIPTION} Defaults to \`/mnt/nosana/volumes/<name>\`.`,
      },
      readonly: { type: "boolean", description: "Mount read-only inside this operation when `true` (defaults to `false`)." },
    },
  },
  MountVolumeRequest: {
    type: "object",
    description: "Payload to mount an S3 volume into one or more operations of a running job.",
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
      description: "Lists the cloud volumes mounted in the job, whether from its job definition or through this API. Served only on the job runtime sidecar, not under `/job/{job}`.",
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
      summary: "Mount a cloud volume",
      description:
        "Mounts an S3 volume into the running containers of one or more `container/run` operations, at a path in each, and into those containers again whenever they restart. Returns `201` when newly mounted and `200` when the volume is already mounted with an identical configuration, from the job definition or an earlier request. Served only on the job runtime sidecar.",
      parameters: [],
      requestBody: { required: true, content: { "application/json": { schema: ref("MountVolumeRequest") } } },
      responses: {
        "200": json("Volume was already mounted with an identical configuration.", ref("MountVolumeResponse")),
        "201": json("Volume mounted.", ref("MountVolumeResponse")),
        "400": err("Invalid volume name, S3 definition, or op targeting."),
        "401": UNAUTHORIZED,
        "404": NO_VOLUMES_JOB,
        "409": err("Volume name or op target conflicts with an existing mount, or the job definition is not set yet."),
        "422": err("The volume mount driver could not verify or mount the S3 source."),
        "429": err("Per-job cloud volume limit reached."),
        "501": err("This node cannot mount volumes into running containers."),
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
      description: "Flushes pending VFS cache writes and unmounts a cloud volume from the job's running containers, whether it came from the job definition or this API; containers the job starts later do not get it. Served only on the job runtime sidecar.",
      parameters: [volumeName],
      responses: {
        "200": json("Volume unmounted.", ref("UnmountVolumeResponse")),
        "400": err("Invalid volume name."),
        "401": UNAUTHORIZED,
        "404": NO_VOLUMES_JOB,
        "501": err("This node cannot mount volumes into running containers."),
        "502": NOT_APPLIED,
        "503": NO_VOLUMES_PROVIDER,
      },
      security: OWNER,
    },
  },
};
