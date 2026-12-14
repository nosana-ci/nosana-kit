---
title: Schema
---

# Job Definition Schema

Nosana job definitions outline how tasks execute on Nosana's decentralized GPU network. Jobs are defined via structured JSON objects detailing commands, images, environment, resources, and container configurations.

## Field Definitions

### 🔹 **Top-Level Fields**

| Field        | Type                | Required? | Description                                                                                 |
| ------------ | ------------------- | --------- | ------------------------------------------------------------------------------------------- |
| `version`    | `string`            | ✅        | Job definition schema version (currently `"0.1"`)                                           |
| `type`       | `"container"`       | ✅        | Specifies the execution type                                                                |
| `meta`       | `object`            | ❌        | Job metadata like trigger type and resources                                                |
| `global`     | `object`            | ❌        | Defaults applied globally across all operations                                             |
| `stay_alive` | `boolean`           | ❌        | Keep the job alive after all operations finish instead of finalizing and releasing the node |
| `volumes`    | `VolumeDefinitions` | ❌        | Optional named volume declarations (local or S3-backed, e.g. `{ "cache": { "type": "local" } }`) |
| `ops`        | `Ops` (`Array`)     | ✅        | Ordered operations/tasks for execution                                                      |

#### stay_alive

When `stay_alive` is `true`, the job does not finalize or release the node once its operations finish (whether they succeeded, failed, or `ops` is empty `[]`). The job remains running with its job API active so you can inspect logs, restart operations, or push a new revision via `POST /job-definition`, until the job is explicitly stopped (`POST /stop`, on-chain stop) or expires. When `false` or omitted, the job finishes as soon as all operations exit.

---

### 🔹 **Meta**

Specifies execution triggers and system resources:

```json
"meta": {
  "trigger": "api",
  "system_resources": { "required_vram": 18 }
}
```

| Field              | Type                             | Description                               |
| ------------------ | -------------------------------- | ----------------------------------------- |
| `trigger`          | `"cli"` or `"dashboard"`         | Job origin trigger type                   |
| `system_resources` | `Record<string, string\|number>` | System-level constraints (e.g., GPU VRAM) |

---

### 🔹 **Global Defaults**

Defaults applied across all operations unless explicitly overridden:

```json
"global": {
  "image": "ubuntu",
  "gpu": true,
  "entrypoint": "/bin/bash",
  "env": { "KEY": "value" },
  "work_dir": "/workspace"
}
```

| Field        | Type                 | Description                   |
| ------------ | -------------------- | ----------------------------- |
| `image`      | `string`             | Default Docker image          |
| `gpu`        | `boolean`            | Default GPU requirement       |
| `entrypoint` | `string \| string[]` | Default Docker entrypoint     |
| `env`        | `object`             | Default environment variables |
| `work_dir`   | `string`             | Default working directory     |

---

### 🔹 **Operations (`ops`)**

Defines tasks within the job:

```json
"ops": [{
  "id": "unique-id",
  "type": "container/run",
  "args": {
    "cmd": ["command", "arg1"],
    "resources": [],
    "authentication": {}
  }
}]
```

| Field  | Required? | Description                                      |
| ------ | --------- | ------------------------------------------------ |
| `id`   | ✅        | Unique identifier per operation                  |
| `type` | ✅        | `"container/run"` or `"container/create-volume"` |
| `args` | ✅        | Operation-specific arguments                     |

---

### 🔹 **Operation Args**

`container/run` type arguments:

| Field            | Type                      | Required? | Description                                                         |
| ---------------- | ------------------------- | --------- | ------------------------------------------------------------------- |
| `image`          | `string`                  | ✅        | Docker image, It is recommended to put the URL to the Docker Image. |
| `cmd`            | `string \| string[]`      | ❌        | Commands to execute                                                 |
| `gpu`            | `boolean`                 | ❌        | GPU requirement                                                     |
| `expose`         | `number \| ExposedPort[]` | ❌        | Ports exposed                                                       |
| `resources`      | `Resource[]`              | ❌        | External data sources                                               |
| `volumes`        | `Volume[]`                | ❌        | Shared named volumes mounted into the container                     |
| `authentication` | `{docker: DockerAuth}`    | ❌        | Docker registry authentication                                      |
| `shm_size`       | `string`                  | ❌        | Size of `/dev/shm` in Docker format, e.g. `"512m"` or `"8g"` (default 64 MiB) |

#### shm_size

Sets the size of the container's shared memory (`/dev/shm`), the same as Docker's `--shm-size`. Containers get 64 MiB by default, which is too small for PyTorch `DataLoader` workers, NCCL and other software that passes data through shared memory.

The value is a string: a number followed by an optional unit `k`, `m`, `g`, `t` or `p` (case-insensitive, optionally with `b` or `ib`). Units are binary (`1g` is 1024 MiB), and a number without a unit is bytes.

```json
{ "image": "pytorch/pytorch:latest", "gpu": true, "shm_size": "8g" }
```

#### volumes

Mounts named volumes into a `container/run` operation. Operations that reference the same `name` automatically mount the same underlying volume — no separate `container/create-volume` operation is required.

| Field      | Type      | Required? | Description                                                                                 |
| ---------- | --------- | --------- | ------------------------------------------------------------------------------------------- |
| `name`     | `string`  | ✅        | Volume identifier (`^[a-zA-Z0-9][a-zA-Z0-9_.-]*$`) shared across operations                 |
| `dest`     | `string`  | ✅        | Absolute mount path inside the container (must start with `/`, e.g. `"/cache"`)             |
| `readonly` | `boolean` | ❌        | Mount read-only when `true`. Defaults to `false` (read-write)                               |

Shared volumes work for both concurrent operations in the same execution group and sequential operations across stages or mid-job definition updates. They are scoped to the job and automatically removed when the job ends.

You may declare volumes explicitly under the top-level `volumes` map as either local (`{ "type": "local" }`) or cloud-backed S3 (`{ "type": "s3", ... }`). Any volume name referenced in `op.args.volumes` that is not listed under top-level `volumes` defaults to a local job-scoped volume.

Top-level S3 volume fields (`type: "s3"`):

| Field    | Type           | Required? | Description                                                                                      |
| -------- | -------------- | --------- | ------------------------------------------------------------------------------------------------ |
| `type`   | `"s3"`         | ✅        | Mounts a live S3-compatible bucket via the node's rclone FUSE sidecar                            |
| `bucket` | `string`       | ❌*       | Bucket name with optional prefix (`"my-bucket/checkpoints"`). Required unless `url` is `s3://…`  |
| `url`    | `string`       | ❌*       | Custom `http(s)://` endpoint (R2, MinIO, Storj) with `bucket`, or `s3://bucket[/prefix]` for AWS |
| `shared` | `boolean`      | ❌        | Set `true` when multiple nodes share the bucket concurrently (shorter directory cache TTL)       |
| `IAM`    | `S3VolumeAuth` | ✅        | `{ REGION, ACCESS_KEY_ID, SECRET_ACCESS_KEY }` for the mount sidecar (use private `logistics.send` delivery so credentials are not pinned publicly on IPFS) |

> `container/create-volume` cannot reference a volume declared as `type: "s3"` under top-level `volumes`.

```json
{
  "volumes": {
    "model-cache": { "type": "local" },
    "checkpoints": {
      "type": "s3",
      "bucket": "my-bucket/checkpoints",
      "url": "https://acct.r2.cloudflarestorage.com",
      "IAM": {
        "REGION": "auto",
        "ACCESS_KEY_ID": "your-access-key",
        "SECRET_ACCESS_KEY": "your-secret-key"
      }
    }
  },
  "ops": [
    {
      "id": "writer",
      "type": "container/run",
      "args": {
        "image": "ubuntu",
        "volumes": [
          { "name": "model-cache", "dest": "/cache" },
          { "name": "checkpoints", "dest": "/checkpoints" }
        ]
      }
    },
    {
      "id": "reader",
      "type": "container/run",
      "args": {
        "image": "ubuntu",
        "volumes": [
          { "name": "model-cache", "dest": "/models", "readonly": true },
          { "name": "checkpoints", "dest": "/checkpoints", "readonly": true }
        ]
      }
    }
  ]
}
```

> `volumes` at the top level is optional for local shared volumes — omitting it and referencing `name` directly in `container/run` `args.volumes` works identically. `container/create-volume` is legacy syntax backed by the same job-scoped shared volume.

#### cmd

The `cmd` array is important to illustrate, because there are is nuance in how to use it.
If you are familiar with how to use the `cmd` property in Docker, you should already have an idea of how this property works.

##### String based CMD

When the first element of the array is the whole command, such as:
`"gunicorn -w 4 -k uvicorn.workers.UvicornWorker main:app"`
Bash will be used as the shell to interpret this command.

##### Array based CMD

Another option is to put each command and every flag as it's own element in an array:
`["/bin/sh", "-c", gunicorn", "-w", "4", "-k", "uvicorn.workers.UvicornWorker", "main:app"]`

With the array based notation, we are able to specify the shell we want to use.
Note that most often you will need to append `-c` flag after `/bin/sh`

You can read more about how to use the `cmd` property by going to the [Docker Documentation](https://docs.docker.com/reference/dockerfile/#cmd).

---

### 🔹 **Resources**

External sources loaded into the container:

**S3 resource example:**

```json
{
  "type": "S3",
  "url": "https://storage.example.com/models",
  "target": "/data/",
  "files": ["model.bin"],
  "IAM": {
    "ACCESS_KEY_ID": "key",
    "SECRET_ACCESS_KEY": "secret"
  }
}
```

**Hugging Face resource example:**


```json
{
  "type": "HF",
  "repo": "TinyLlama/TinyLlama-1.1B-Chat-v1.0",
  "target": "/data-models/"
}
```

You can read more about how resources at [Resources](./resources.md)

---

### 🔹 **Docker Authentication**

Authenticate to private Docker registries:

```json
"authentication": {
  "docker": {
    "username": "user",
    "password": "pass",
    "email": "optional",
    "server": "optional registry URL"
  }
}
```

## Example

Here is a simple example Job Definition of an Pytorch Jupyter Notebook:

```json
{
  "version": "0.1",
  "type": "container",
  "ops": [
    {
      "type": "container/run",
      "id": "Pytorch",
      "args": {
        "image": "docker.io/nosana/pytorch-jupyter:2.0.0",
        "cmd": [
          "jupyter",
          "lab",
          "--ip=0.0.0.0",
          "--port=8888",
          "--no-browser",
          "--allow-root",
          "--ServerApp.token=''",
          "--ServerApp.password=''"
        ],
        "expose": 8888,
        "gpu": true
      }
    }
  ],
  "meta": {
    "trigger": "deployment-manager",
    "system_requirements": {
      "required_vram": 4
    }
  }
}
```


## Validating a Job Definition

The SDK exports a strict validator (`validateJobDefinition`) plus JSON Schemas (`jobSchemas`) so you can check a job definition against this schema before posting it. See [Validation](./validation.md).
