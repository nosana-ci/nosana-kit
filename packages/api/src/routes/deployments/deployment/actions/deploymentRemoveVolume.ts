import { errorFormatter } from '../../../../utils/errorFormatter.js';

import type { DeploymentManagerClient } from '../../../../client/deployment-manager/index.js';
import type {
  DeploymentState,
  DeploymentVolumeDetachResult,
} from '../../types.js';

/**
 * Detaches a persistent volume from a deployment and flushes/unmounts it from
 * every running job.
 */
export async function deploymentRemoveVolume(
  name: string,
  client: DeploymentManagerClient,
  state: DeploymentState,
): Promise<DeploymentVolumeDetachResult> {
  const { data, error } = await client.DELETE('/deployments/{deployment}/volumes/{name}', {
    params: { path: { deployment: state.id, name } },
  });

  if (error || !data) {
    throw errorFormatter('Error removing deployment volume', error);
  }

  return data;
}
