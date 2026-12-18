import type { NodeApiSchema } from '@nosana/types';
import type { NodeJobRequestOptions } from './types.js';

type VolumeSchemas = NodeApiSchema.components['schemas'];

/** One operation's view of an active hot-mounted cloud volume. */
export type NodeMountedVolumeOp = VolumeSchemas['MountedVolumeOpView'];

/** Active mounted cloud volume on a running job (credentials are never returned). */
export type NodeMountedVolume = VolumeSchemas['MountedVolumeView'];

/** Per-op attachment entry when hot-mounting a volume on a running job. */
export type NodeMountVolumeOpRequest = VolumeSchemas['MountVolumeOpRequest'];

/** Request payload to hot-mount an S3 volume into one or more operations of a running job. */
export type NodeMountVolumeRequest = VolumeSchemas['MountVolumeRequest'];

/** Outcome of hot-mounting a volume via `job.volumes.mount`. */
export interface NodeMountVolumeResult {
  volume: NodeMountedVolume;
  /**
   * `true` when the volume was already mounted with an identical configuration
   * (HTTP 200), `false` when newly mounted (HTTP 201).
   */
  alreadyMounted: boolean;
}

/** Outcome of unmounting a dynamic cloud volume via `job.volumes.unmount`. */
export type NodeUnmountVolumeResult = VolumeSchemas['UnmountVolumeResponse'];

/**
 * Hot-swappable cloud volume API served directly by a running job's runtime
 * sidecar (`https://<job>.<domain>/volumes*`). Never falls back to the node host.
 * @group @nosana/api
 */
export interface NodeJobVolumes {
  /** Lists cloud volumes currently mounted on the job (credentials are never returned). */
  list(options?: NodeJobRequestOptions): Promise<NodeMountedVolume[]>;
  /**
   * Hot-mounts an S3 volume into one or more `container/run` operations, under
   * `/mnt/nosana/volumes` or at an absolute path in each (see `isValidHotVolumeTarget`).
   */
  mount(
    request: NodeMountVolumeRequest,
    options?: NodeJobRequestOptions,
  ): Promise<NodeMountVolumeResult>;
  /** Flushes pending VFS cache writes and unmounts a dynamic cloud volume by name. */
  unmount(
    name: string,
    options?: NodeJobRequestOptions,
  ): Promise<NodeUnmountVolumeResult>;
}
