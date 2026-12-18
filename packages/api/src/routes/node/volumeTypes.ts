import type { NodeApiSchema } from '@nosana/types';
import type { NodeJobRequestOptions } from './types.js';

type VolumeSchemas = NodeApiSchema.components['schemas'];

/** One operation's view of a mounted cloud volume. */
export type NodeMountedVolumeOp = VolumeSchemas['MountedVolumeOpView'];

/** A cloud volume mounted in a running job, from its job definition or `mount` (credentials are never returned). */
export type NodeMountedVolume = VolumeSchemas['MountedVolumeView'];

/** Where one operation sees a volume mounted through `mount`. */
export type NodeMountVolumeOpRequest = VolumeSchemas['MountVolumeOpRequest'];

/** Request payload to mount an S3 volume into one or more operations of a running job. */
export type NodeMountVolumeRequest = VolumeSchemas['MountVolumeRequest'];

/** Outcome of mounting a volume via `job.volumes.mount`. */
export interface NodeMountVolumeResult {
  volume: NodeMountedVolume;
  /**
   * `true` when the volume was already mounted with an identical configuration
   * (HTTP 200), `false` when newly mounted (HTTP 201).
   */
  alreadyMounted: boolean;
}

/** Outcome of unmounting a cloud volume via `job.volumes.unmount`. */
export type NodeUnmountVolumeResult = VolumeSchemas['UnmountVolumeResponse'];

/**
 * Cloud volume API of a running job, served directly by its runtime
 * sidecar (`https://<job>.<domain>/volumes*`). Never falls back to the node host.
 * @group @nosana/api
 */
export interface NodeJobVolumes {
  /** Lists the cloud volumes mounted in the job, from its definition or `mount` (credentials are never returned). */
  list(options?: NodeJobRequestOptions): Promise<NodeMountedVolume[]>;
  /**
   * Mounts an S3 volume into the running containers of one or more
   * `container/run` operations, at a path in each (see `volumeTargetProblem`).
   */
  mount(
    request: NodeMountVolumeRequest,
    options?: NodeJobRequestOptions,
  ): Promise<NodeMountVolumeResult>;
  /**
   * Flushes pending VFS cache writes and unmounts a cloud volume by name, whether
   * it came from the job definition or `mount`.
   */
  unmount(
    name: string,
    options?: NodeJobRequestOptions,
  ): Promise<NodeUnmountVolumeResult>;
}
