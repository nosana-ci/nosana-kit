import { errorFormatter } from '../../../../utils/errorFormatter.js';
import { requireSidecarClient } from '../../sidecar.js';

import type {
  NodeJobContext,
  NodeJobRequestOptions,
  NodeJobVolumes,
  NodeMountedVolume,
  NodeMountVolumeRequest,
  NodeMountVolumeResult,
  NodeUnmountVolumeResult,
} from '../../types.js';

const FEATURE = 'Dynamic job volumes';

/**
 * Creates the `job.volumes` client for hot-swappable cloud volumes on a running
 * job. All requests go directly to the job runtime sidecar
 * (`https://<job>.<domain>/volumes*`) and reject with `JOB_RUNTIME_UNAVAILABLE`
 * when no sidecar is running.
 */
export function createNodeJobVolumes(context: NodeJobContext): NodeJobVolumes {
  return {
    list: (options) => listJobVolumes(context, options),
    mount: (request, options) => mountJobVolume(context, request, options),
    unmount: (name, options) => unmountJobVolume(context, name, options),
  };
}

async function listJobVolumes(
  context: NodeJobContext,
  { signal }: NodeJobRequestOptions = {},
): Promise<NodeMountedVolume[]> {
  const client = await requireSidecarClient(context, FEATURE, signal);
  const { data, error, response } = await client.GET('/volumes', { signal });
  if ((error !== undefined && error !== null) || data === undefined) {
    throw errorFormatter('Failed to list mounted job volumes', error, response);
  }
  return data.volumes;
}

async function mountJobVolume(
  context: NodeJobContext,
  request: NodeMountVolumeRequest,
  { signal }: NodeJobRequestOptions = {},
): Promise<NodeMountVolumeResult> {
  const client = await requireSidecarClient(context, FEATURE, signal);
  const { data, error, response } = await client.POST('/volumes', {
    body: request,
    signal,
  });
  if ((error !== undefined && error !== null) || data === undefined) {
    throw errorFormatter('Failed to mount job volume', error, response);
  }
  return {
    volume: data.volume,
    alreadyMounted: response.status === 200,
  };
}

async function unmountJobVolume(
  context: NodeJobContext,
  name: string,
  { signal }: NodeJobRequestOptions = {},
): Promise<NodeUnmountVolumeResult> {
  const client = await requireSidecarClient(context, FEATURE, signal);
  const { data, error, response } = await client.DELETE('/volumes/{name}', {
    params: { path: { name } },
    signal,
  });
  if ((error !== undefined && error !== null) || data === undefined) {
    throw errorFormatter('Failed to unmount job volume', error, response);
  }
  return data;
}
