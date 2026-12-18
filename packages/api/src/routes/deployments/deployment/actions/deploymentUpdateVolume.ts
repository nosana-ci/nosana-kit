import { errorFormatter } from '../../../../utils/errorFormatter.js';

import type { DeploymentManagerClient } from '../../../../client/deployment-manager/index.js';
import type {
  DeploymentState,
  DeploymentUpdateVolumeBody,
  DeploymentVolumeMutationResult,
} from '../../types.js';

/**
 * Updates a deployment volume's S3 configuration and/or per-op targeting, and
 * remounts it with the change in every running job.
 */
export async function deploymentUpdateVolume(
  name: string,
  body: DeploymentUpdateVolumeBody,
  client: DeploymentManagerClient,
  state: DeploymentState,
): Promise<DeploymentVolumeMutationResult> {
  const { data, error } = await client.PATCH('/deployments/{deployment}/volumes/{name}', {
    params: { path: { deployment: state.id, name } },
    body,
  });

  if (error || !data) {
    throw errorFormatter('Error updating deployment volume', error);
  }

  return data;
}
