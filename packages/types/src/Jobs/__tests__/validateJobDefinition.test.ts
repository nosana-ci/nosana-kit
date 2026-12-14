/**
 * Runs against the built validator: typia only transforms `validateJobDefinition`
 * in the `tsc` build, not under vitest, so build the package before testing
 * (`pnpm --filter @nosana/types build`, as CI does).
 */
import { validateJobDefinition } from "../../../dist/Jobs/index.js";

const definition = (ops: unknown[]) => ({ version: "0.1", type: "container", ops });

const run = { type: "container/run", id: "run", args: { image: "ubuntu" } };
const runWith = (args: object) => definition([{ ...run, args: { ...run.args, ...args } }]);

describe("validateJobDefinition", () => {
  // Accepts everything @nosana/sdk 0.4.87 accepted.
  it("accepts a definition without the deprecated type", () => {
    expect(validateJobDefinition({ version: "0.1", ops: [run] }).success).toBe(true);
  });

  it.each(["container", "vm", "cvm", "anything"])("accepts the deprecated type %s", (type) => {
    expect(validateJobDefinition({ version: "0.1", type, ops: [run] }).success).toBe(true);
  });

  it("rejects a non-string type", () => {
    expect(validateJobDefinition({ version: "0.1", type: 1, ops: [run] }).success).toBe(false);
  });

  it.each(["0.1", "0.2", "1.0"])("accepts version %s", (version) => {
    expect(validateJobDefinition({ version, ops: [run] }).success).toBe(true);
  });

  it("rejects a definition without a version", () => {
    expect(validateJobDefinition({ ops: [run] }).success).toBe(false);
  });

  describe("stay_alive", () => {
    it.each([true, false])("accepts stay_alive: %s", (stay_alive) => {
      expect(validateJobDefinition({ ...definition([run]), stay_alive }).success).toBe(true);
    });

    it("accepts stay_alive: true with empty ops", () => {
      expect(validateJobDefinition({ ...definition([]), stay_alive: true }).success).toBe(true);
    });

    it.each([["true"], [1], [0], [null], [{}]])("rejects non-boolean stay_alive %s", (stay_alive) => {
      expect(validateJobDefinition({ ...definition([run]), stay_alive }).success).toBe(false);
    });
  });

  it.each([
    ["send only", { send: { type: "api", args: { endpoint: "https://example.com" } } }],
    ["receive only", { receive: { type: "api-listen", args: {} } }],
    ["neither", {}],
  ])("accepts logistics with %s", (_, logistics) => {
    expect(validateJobDefinition({ ...definition([run]), logistics }).success).toBe(true);
  });

  it("accepts meta with arbitrary values", () => {
    const meta = { trigger: "cli", flag: true, none: null, nested: { a: { b: [{ c: 1 }] } } };
    expect(validateJobDefinition({ ...definition([run]), meta }).success).toBe(true);
  });

  it("still checks meta.trigger and meta.system_resources", () => {
    expect(validateJobDefinition({ ...definition([run]), meta: { trigger: 1 } }).success).toBe(false);
    expect(
      validateJobDefinition({ ...definition([run]), meta: { system_resources: { a: true } } }).success,
    ).toBe(false);
  });

  it.each([
    ["a top-level range", "8000-8010"],
    ["a range in an array", ["8000-8010", 9090]],
    ["an ExposedPort with a range", [{ port: "8000-8010", type: "api" }]],
    ["a tcp ExposedPort", [{ port: 2222, type: "tcp" }]],
  ])("accepts expose with %s", (_, expose) => {
    expect(validateJobDefinition(runWith({ expose })).success).toBe(true);
  });

  it.each(["9000-8000", "8000-8000", "8000:8010"])("rejects the port range %s", (expose) => {
    expect(validateJobDefinition(runWith({ expose })).success).toBe(false);
  });

  it("rejects an unknown service type", () => {
    expect(validateJobDefinition(runWith({ expose: [{ port: 2222, type: "udp" }] })).success).toBe(false);
  });

  it("rejects a number port inside an exposed range", () => {
    expect(validateJobDefinition(runWith({ expose: ["8000-8010", 8005] })).success).toBe(false);
  });

  describe("health checks", () => {
    const http = { type: "http", path: "/health", method: "GET", expected_status: 200 };
    const websocket = { type: "websocket", expected_response: "pong" };
    const withChecks = (...health_checks: object[]) =>
      runWith({ expose: [{ port: 8000, health_checks }] });
    const probeSettings = {
      interval_seconds: 30,
      timeout_seconds: 10,
      failure_threshold: 3,
      restart_on_failure: true,
      max_restarts: 0,
    };

    it.each([
      ["a startup-only check", { ...http, continuous: false }],
      ["a continuous check without settings", { ...http, continuous: true }],
      ["a continuous http check with probe settings", { ...http, continuous: true, ...probeSettings }],
      ["a continuous websocket check with probe settings", { ...websocket, continuous: true, ...probeSettings }],
    ])("accepts %s", (_, check) => {
      expect(validateJobDefinition(withChecks(check)).success).toBe(true);
    });

    it("accepts a startup check followed by a continuous one", () => {
      const startup = { ...http, path: "/startup", continuous: false };
      const liveness = { ...http, path: "/liveness", continuous: true, failure_threshold: 3 };
      expect(validateJobDefinition(withChecks(startup, liveness)).success).toBe(true);
    });

    it.each(Object.entries(probeSettings))("rejects %s on a startup-only check", (key, value) => {
      expect(validateJobDefinition(withChecks({ ...http, continuous: false, [key]: value })).success).toBe(false);
    });

    it.each([
      ["interval_seconds", 0],
      ["timeout_seconds", 0],
      ["failure_threshold", 0],
      ["failure_threshold", 2.5],
      ["interval_seconds", -30],
      ["max_restarts", -1],
    ])("rejects %s of %s", (key, value) => {
      expect(validateJobDefinition(withChecks({ ...http, continuous: true, [key]: value })).success).toBe(false);
    });
  });

  it("accepts container/run with trusted_execution_env", () => {
    const result = validateJobDefinition(
      definition([
        { type: "container/run", id: "run", args: { image: "ubuntu", trusted_execution_env: "SEV-SNP" } },
      ]),
    );
    expect(result.success).toBe(true);
  });

  it("rejects an unknown trusted_execution_env", () => {
    const result = validateJobDefinition(
      definition([
        { type: "container/run", id: "run", args: { image: "ubuntu", trusted_execution_env: "TDX" } },
      ]),
    );
    expect(result.success).toBe(false);
  });

  it("rejects container/run with both gpu and trusted_execution_env", () => {
    const result = validateJobDefinition(
      definition([
        { type: "container/run", id: "run", args: { image: "ubuntu", gpu: true, trusted_execution_env: "SEV-SNP" } },
      ]),
    );
    expect(result.success).toBe(false);
    if (result.success) return;
    // typia reports the failing tag by type name, not by the tag's `message`.
    expect(result.errors).toEqual([
      expect.objectContaining({ path: "$input.ops", expected: expect.stringContaining("GpuTeeConflict") }),
    ]);
  });

  it("accepts container/run with required_vram and output", () => {
    const result = validateJobDefinition(
      definition([
        { type: "container/run", id: "run", args: { image: "ubuntu", gpu: true, required_vram: 24, output: "/out" } },
      ]),
    );
    expect(result.success).toBe(true);
  });

  it.each(["512m", "8g", "1gb", "2GiB", "67108864"])("accepts container/run with shm_size %s", (shm_size) => {
    expect(validateJobDefinition(runWith({ shm_size })).success).toBe(true);
  });

  it.each([["0"], ["8x"], ["-1g"], [""], [8589934592]])("rejects container/run with shm_size %s", (shm_size) => {
    expect(validateJobDefinition(runWith({ shm_size })).success).toBe(false);
  });

  describe("volumes", () => {
    it("accepts shared volumes across multiple ops without container/create-volume", () => {
      const result = validateJobDefinition(
        definition([
          {
            type: "container/run",
            id: "writer",
            args: {
              image: "ubuntu",
              volumes: [{ name: "model-cache", dest: "/cache", readonly: false }],
            },
          },
          {
            type: "container/run",
            id: "reader",
            args: {
              image: "ubuntu",
              volumes: [{ name: "model-cache", dest: "/models", readonly: true }],
            },
          },
          {
            type: "container/run",
            id: "default-rw",
            args: {
              image: "ubuntu",
              volumes: [{ name: "model-cache", dest: "/workspace/cache" }],
            },
          },
        ]),
      );
      expect(result.success).toBe(true);
    });

    it.each(["", "has space", "a/b", "a:b", "a::b", "-bad", ".bad", "_bad"])(
      "rejects volume with invalid name %s",
      (name) => {
        expect(
          validateJobDefinition(runWith({ volumes: [{ name, dest: "/cache" }] })).success,
        ).toBe(false);
      },
    );

    it.each(["", "/", "relative/path", "./cache"])(
      "rejects volume with invalid dest %s",
      (dest) => {
        expect(
          validateJobDefinition(runWith({ volumes: [{ name: "cache", dest }] })).success,
        ).toBe(false);
      },
    );

    it.each(["true", 1, null])("rejects volume with non-boolean readonly %s", (readonly) => {
      expect(
        validateJobDefinition(runWith({ volumes: [{ name: "cache", dest: "/cache", readonly }] }))
          .success,
      ).toBe(false);
    });

    it("rejects volume with unknown extra properties", () => {
      expect(
        validateJobDefinition(
          runWith({ volumes: [{ name: "cache", dest: "/cache", mode: "ro" }] }),
        ).success,
      ).toBe(false);
    });

    it("validates container/create-volume name", () => {
      expect(
        validateJobDefinition(
          definition([{ type: "container/create-volume", id: "vol", args: { name: "my-vol_1.0" } }]),
        ).success,
      ).toBe(true);
      expect(
        validateJobDefinition(
          definition([{ type: "container/create-volume", id: "vol", args: { name: "bad:name" } }]),
        ).success,
      ).toBe(false);
    });

    it("accepts optional top-level local volume definitions", () => {
      expect(
        validateJobDefinition({
          ...definition([
            {
              type: "container/run",
              id: "writer",
              args: {
                image: "ubuntu",
                volumes: [{ name: "model-cache", dest: "/cache" }],
              },
            },
          ]),
          volumes: {
            "model-cache": { type: "local" },
          },
        }).success,
      ).toBe(true);

      expect(
        validateJobDefinition({
          ...definition([run]),
          volumes: {},
        }).success,
      ).toBe(true);
    });

    it.each(["", "has space", "a/b", "a:b", "-bad", ".bad", "_bad"])(
      "rejects top-level volume with invalid name %s",
      (name) => {
        expect(
          validateJobDefinition({
            ...definition([run]),
            volumes: { [name]: { type: "local" } },
          }).success,
        ).toBe(false);
      },
    );

    it("rejects top-level volume with unknown type or extra properties", () => {
      expect(
        validateJobDefinition({
          ...definition([run]),
          volumes: { cache: { type: "unknown" } },
        }).success,
      ).toBe(false);

      expect(
        validateJobDefinition({
          ...definition([run]),
          volumes: { cache: { type: "local", extra: true } },
        }).success,
      ).toBe(false);
    });

    const validIam = {
      REGION: "auto",
      ACCESS_KEY_ID: "key-id",
      SECRET_ACCESS_KEY: "secret-key",
    };

    it.each([
      [
        "custom endpoint + bucket",
        {
          type: "s3",
          bucket: "my-bucket/checkpoints",
          url: "https://acct.r2.cloudflarestorage.com",
          IAM: validIam,
        },
      ],
      [
        "AWS bucket without custom url",
        {
          type: "s3",
          bucket: "my-aws-bucket",
          shared: true,
          IAM: { ...validIam, REGION: "us-east-1" },
        },
      ],
      [
        "s3:// URI without bucket",
        {
          type: "s3",
          url: "s3://my-aws-bucket/prefix",
          shared: false,
          IAM: { ...validIam, REGION: "us-east-1" },
        },
      ],
    ])("accepts top-level S3 volume definition (%s)", (_, s3Def) => {
      expect(
        validateJobDefinition({
          ...definition([
            {
              type: "container/run",
              id: "worker",
              args: {
                image: "ubuntu",
                volumes: [
                  { name: "workspace", dest: "/workspace" },
                  { name: "scratch", dest: "/scratch" },
                ],
              },
            },
          ]),
          volumes: {
            workspace: s3Def,
            scratch: { type: "local" },
          },
        }).success,
      ).toBe(true);
    });

    it.each([
      ["missing bucket and url", { type: "s3", IAM: validIam }],
      [
        "custom endpoint without bucket",
        { type: "s3", url: "https://acct.r2.cloudflarestorage.com", IAM: validIam },
      ],
      [
        "ambiguous bucket with s3:// url",
        { type: "s3", bucket: "my-bucket", url: "s3://other", IAM: validIam },
      ],
      [
        "slash-only bucket",
        { type: "s3", bucket: "///", IAM: validIam },
      ],
      [
        "empty s3:// uri",
        { type: "s3", url: "s3://", IAM: validIam },
      ],
      [
        "missing IAM",
        { type: "s3", bucket: "my-bucket" },
      ],
      [
        "whitespace-only ACCESS_KEY_ID",
        { type: "s3", bucket: "my-bucket", IAM: { ...validIam, ACCESS_KEY_ID: "   " } },
      ],
      [
        "empty SECRET_ACCESS_KEY",
        { type: "s3", bucket: "my-bucket", IAM: { ...validIam, SECRET_ACCESS_KEY: "" } },
      ],
      [
        "non-boolean shared flag",
        { type: "s3", bucket: "my-bucket", shared: "yes", IAM: validIam },
      ],
      [
        "unknown extra property",
        { type: "s3", bucket: "my-bucket", extra: 1, IAM: validIam },
      ],
      [
        "empty REGION",
        { type: "s3", bucket: "my-bucket", IAM: { ...validIam, REGION: "" } },
      ],
      [
        "url with userinfo credentials",
        { type: "s3", bucket: "my-bucket", url: "https://user:pass@r2.example.com", IAM: validIam },
      ],
      [
        "url with query string",
        { type: "s3", bucket: "my-bucket", url: "https://r2.example.com?foo=bar", IAM: validIam },
      ],
      [
        "bucket with path traversal",
        { type: "s3", bucket: "my-bucket/../other", IAM: validIam },
      ],
      [
        "s3 uri with path traversal",
        { type: "s3", url: "s3://my-bucket/../other", IAM: validIam },
      ],
      [
        "literal placeholder in bucket",
        { type: "s3", bucket: "%%global.variables.BUCKET%%", IAM: validIam },
      ],
      [
        "uppercase S3:// scheme",
        { type: "s3", url: "S3://my-bucket", IAM: validIam },
      ],
      [
        "trailing space in ACCESS_KEY_ID",
        { type: "s3", bucket: "my-bucket", IAM: { ...validIam, ACCESS_KEY_ID: "key " } },
      ],
    ])("rejects invalid top-level S3 volume definition (%s)", (_, s3Def) => {
      expect(
        validateJobDefinition({
          ...definition([run]),
          volumes: { workspace: s3Def },
        }).success,
      ).toBe(false);
    });

    it("rejects container/create-volume targeting a top-level S3 volume", () => {
      expect(
        validateJobDefinition({
          ...definition([
            { type: "container/create-volume", id: "cv", args: { name: "workspace" } },
          ]),
          volumes: {
            workspace: { type: "s3", bucket: "my-bucket", IAM: validIam },
          },
        }).success,
      ).toBe(false);

      // Local top-level volume with legacy container/create-volume remains valid.
      expect(
        validateJobDefinition({
          ...definition([
            { type: "container/create-volume", id: "cv", args: { name: "scratch" } },
          ]),
          volumes: {
            scratch: { type: "local" },
          },
        }).success,
      ).toBe(true);
    });
  });

  it.each(["vm/run", "cvm/run"])("accepts a %s op", (type) => {
    const result = validateJobDefinition(
      definition([
        {
          type,
          id: "vm",
          args: {
            image: "https://example.com/disk.qcow2",
            cpu: 4,
            memory: "16G",
            disk: 20480,
            gpu: true,
            cmd: ["python3", "serve.py"],
            env: { MODEL: "llama" },
            expose: 8000,
            private: true,
            restart_policy: "on-failure",
          },
        },
      ]),
    );
    expect(result.success).toBe(true);
  });
});
