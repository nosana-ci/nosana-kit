import type { DeploymentId } from "../../Deployments/index.js";
import type { VolumeDefinitions } from "./args/volumes.js";
import type { Global } from "./global/index.js";
import type { Logistics } from "./logistics/index.js";
import type { Meta } from "./meta/index.js";
import type { Ops } from "./operations/index.js";
import type { SSH } from "./ssh/index.js";

export * from "./args/index.js";
export * from "./execution/index.js";
export * from "./global/index.js";
export * from "./logistics/index.js";
export * from "./meta/index.js";
export * from "./operations/index.js";
export * from "./results/index.js";
export * from "./ssh/index.js";

export type JobDefinition = {
  version: string;
  /**
   * @deprecated The execution environment is no longer derived from the job
   * definition — it is the node operator's `--vm`/`--cvm` choice. Retained as
   * an optional, unvalidated field so type-less jobs and legacy jobs still
   * carrying `'container' | 'vm' | 'cvm'` continue to validate. Do not read it.
   */
  type?: string;
  logistics?: Logistics;
  deployment_id?: DeploymentId;
  ssh?: SSH,
  meta?: Meta;
  global?: Global;
  /**
   * When `true`, the job stays alive after all operations finish (whether they
   * succeeded, failed, or `ops` is empty) instead of finalizing and releasing
   * the node. The job remains running — with its job API active for updates
   * (`POST /job-definition`), restarts, logs, and SSH — until explicitly
   * stopped or expired.
   */
  stay_alive?: boolean;
  /** Optional top-level named volume declarations referenced by `container/run` `args.volumes`. */
  volumes?: VolumeDefinitions;
  ops: Ops;
};