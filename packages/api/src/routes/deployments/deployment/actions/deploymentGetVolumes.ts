import { errorFormatter } from '../../../../utils/errorFormatter.js';

import type { DeploymentManagerClient } from '../../../../client/deployment-manager/index.js';
import type { DeploymentState, DeploymentVolumesResponse } from '../../types.js';

/**
 * Gets the persistent volumes configured for a deployment (credentials redacted).
 */
export async function deploymentGetVolumes(
  client: DeploymentManagerClient,
  state: DeploymentState,
): Promise<DeploymentVolumesResponse> {
  const { data, error } = await client.GET('/deployments/{deployment}/volumes', {
    params: { path: { deployment: state.id } },
  });

  if (error || !data) {
    throw errorFormatter('Error getting deployment volumes', error);
  }

  return data;
}
