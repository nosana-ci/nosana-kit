import { errorFormatter } from '../../../../utils/errorFormatter.js';

import type { DeploymentManagerClient } from '../../../../client/deployment-manager/index.js';
import type {
  DeploymentAttachVolumeBody,
  DeploymentState,
  DeploymentVolumeMutationResult,
} from '../../types.js';

/**
 * Attaches a persistent S3 volume to a confidential deployment and hot-mounts
 * it onto every running job, at each op's target (see `hotVolumeTargetProblem`).
 */
export async function deploymentAddVolume(
  body: DeploymentAttachVolumeBody,
  client: DeploymentManagerClient,
  state: DeploymentState,
): Promise<DeploymentVolumeMutationResult> {
  const { data, error } = await client.POST('/deployments/{deployment}/volumes', {
    params: { path: { deployment: state.id } },
    body,
  });

  if (error || !data) {
    throw errorFormatter('Error adding deployment volume', error);
  }

  return data;
}
