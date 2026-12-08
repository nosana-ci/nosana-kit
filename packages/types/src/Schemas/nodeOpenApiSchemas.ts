import { SOLANA_ADDRESS_PATTERN } from "../Common/index.js";

export type OpenApiSchema = Record<string, unknown>;

export const ref = (name: string): OpenApiSchema => ({ $ref: `#/components/schemas/${name}` });
const nullable = (type: string): OpenApiSchema => ({ oneOf: [{ type }, { type: "null" }] });

/** GPU load and VRAM, in the same units as a container's `memory` stat: usage in MiB, limit in GiB. */
const gpuFigures: OpenApiSchema = {
  gpu_percent: { type: "number" },
  memory_usage: { type: "number" },
  memory_limit: { type: "number" },
  memory_percent: { type: "number" },
};

/** Component schemas owned by the node API; job definition and flow schemas come from typia. */
export const nodeOwnSchemas: Record<string, OpenApiSchema> = {
  Address: { type: "string", pattern: SOLANA_ADDRESS_PATTERN, description: "A Solana address in base58." },
  NodeError: {
    description: "The node answers failures with a sentence or with `{ error }`.",
    oneOf: [{ type: "string" }, { type: "object", required: ["error"], properties: { error: { type: "string" } } }],
  },
  NodeInfo: {
    type: "object",
    required: ["state", "info", "resources"],
    additionalProperties: true,
    properties: {
      state: { type: "string", description: "What the node is doing right now, as classified by its monitor." },
      info: {
        type: "object",
        additionalProperties: true,
        properties: {
          gpus: {
            type: "object",
            additionalProperties: true,
            properties: {
              devices: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: true,
                  properties: { index: { type: "integer" }, name: { type: "string" }, uuid: { type: "string" }, memory: {}, network_architecture: {} },
                },
              },
            },
          },
          network: { type: "object", additionalProperties: true, description: "Network details with the IP address redacted." },
        },
      },
      resources: {
        type: "object",
        required: ["images", "volumes"],
        properties: { images: { type: "array", items: { type: "string" } }, volumes: { type: "array", items: { type: "string" } } },
      },
    },
  },
  OpStateSummary: {
    type: "object",
    description: "An operation's state as the info stream sends it: `OpState` without its logs and provider handle.",
    properties: {
      operationId: nullable("string"),
      group: nullable("string"),
      status: nullable("string"),
      startTime: nullable("integer"),
      endTime: nullable("integer"),
      exitCode: nullable("integer"),
      results: { type: "object", additionalProperties: { oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] } },
      error: { type: "object", required: ["event", "message"], properties: { event: { type: "string" }, message: { type: "string" }, code: { type: "integer" } } },
      errors: { type: "array", items: ref("OpStateError") },
      diagnostics: { type: "object", required: ["reason"], properties: { reason: ref("DiagnosticsReason"), state: ref("DiagnosticsState") } },
    },
  },
  OperationStatuses: { type: "object", description: "Status per operation, keyed by operation id.", additionalProperties: nullable("string") },
  JobInfo: {
    type: "object",
    description: "One frame of the job info stream: the flow without logs, plus task status.",
    required: ["status", "startTime", "endTime", "errors", "opStates", "operations"],
    properties: {
      status: { type: "string" },
      startTime: { type: "integer" },
      endTime: nullable("integer"),
      errors: { type: "array", items: {} },
      opStates: { type: "array", items: ref("OpStateSummary") },
      revisions: {
        type: "array",
        description: "Archived operation states from prior job definitions, oldest first.",
        items: {
          type: "object",
          required: ["opStates"],
          properties: { opStates: { type: "array", items: ref("OpStateSummary") } },
        },
      },
      secrets: ref("FlowSecrets"),
      operations: {
        oneOf: [
          {
            type: "object",
            required: ["all", "currentGroupStatus"],
            properties: {
              all: { oneOf: [ref("OperationStatuses"), { type: "null" }] },
              currentGroup: { type: "string" },
              currentGroupStatus: { oneOf: [ref("OperationStatuses"), { type: "null" }] },
            },
          },
          { type: "null" },
        ],
      },
    },
  },
  JobEndpoints: {
    type: "object",
    required: ["urls", "status"],
    properties: { urls: ref("JobExposeSecrets"), status: { type: "string", enum: ["ONLINE", "OFFLINE"] } },
  },
  TaskStat: {
    type: "object",
    required: ["opId", "timestamp", "cpu", "memory", "disk", "network"],
    properties: {
      opId: { type: "string" },
      timestamp: { type: "integer", description: "Unix milliseconds." },
      cpu: { type: "object", required: ["cpu_percent"], properties: { cpu_percent: { type: "number" } } },
      memory: {
        type: "object",
        required: ["memory_usage", "memory_limit", "memory_percent"],
        properties: { memory_usage: { type: "number" }, memory_limit: { type: "number" }, memory_percent: { type: "number" } },
      },
      disk: { type: "object", required: ["read", "write"], properties: { read: { type: "number" }, write: { type: "number" } } },
      network: { type: "object", required: ["received", "sent"], properties: { received: { type: "number" }, sent: { type: "number" } } },
      gpu: {
        ...ref("TaskGpuStat"),
        description:
          "The container's share of the node's GPUs, attributed by the processes it owns. Only on GPU operations, " +
          "absent when the reading is unavailable, and only from the job's runtime sidecar: the node's own stats never carry it.",
      },
    },
  },
  TaskGpuStat: {
    type: "object",
    description: "GPU load and VRAM in total and per device. Memory is in MiB (usage) and GiB (limit), like `memory`.",
    required: [...Object.keys(gpuFigures), "devices"],
    properties: {
      ...gpuFigures,
      devices: {
        type: "array",
        items: {
          type: "object",
          required: ["index", ...Object.keys(gpuFigures)],
          properties: { index: { type: "integer", description: "The device's index on the node." }, ...gpuFigures },
        },
      },
    },
  },
  TaskLog: {
    type: "object",
    required: ["opId", "group", "type", "timestamp", "message"],
    properties: { opId: { type: "string" }, group: { type: "string" }, type: { type: "string" }, timestamp: { type: "integer" }, message: {} },
  },
  ActionResult: { type: "object", required: ["message"], properties: { message: { type: "string" } } },
  SshPublicKey: {
    type: "string",
    maxLength: 8192,
    description: "One OpenSSH `authorized_keys` line: algorithm, base64 key material and an optional comment.",
  },
  SshAuthorizationRequest: {
    type: "object",
    required: ["sshPublicKey"],
    properties: {
      sshPublicKey: ref("SshPublicKey"),
      expiresAt: { type: "string", format: "date-time", description: "Omit for access until the key is revoked or the job ends." },
    },
  },
  SshAuthorization: {
    type: "object",
    required: ["job", "sshUser", "authorized"],
    properties: {
      job: ref("Address"),
      sshUser: { type: "string", description: "Always `nosana`; the hostname identifies the job and operation." },
      authorized: { type: "boolean", const: true },
      expiresAt: { type: "string", format: "date-time" },
    },
  },
  SshAuthorizedKey: {
    type: "object",
    required: ["sshPublicKey"],
    properties: { sshPublicKey: ref("SshPublicKey"), expiresAt: { type: "string", format: "date-time", description: "Absent for permanent keys." } },
  },
  SshKeys: {
    type: "object",
    required: ["job", "sshUser", "keys"],
    properties: { job: ref("Address"), sshUser: { type: "string" }, keys: { type: "array", items: ref("SshAuthorizedKey") } },
  },
  SshRevocationRequest: { type: "object", required: ["sshPublicKey"], properties: { sshPublicKey: ref("SshPublicKey") } },
  SshRevocation: {
    type: "object",
    required: ["job", "sshUser", "revoked"],
    properties: { job: ref("Address"), sshUser: { type: "string" }, revoked: { type: "boolean", const: true } },
  },
};
