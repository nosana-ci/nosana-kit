import {
  deploymentAddVolume,
  deploymentGetVolumes,
  deploymentRemoveVolume,
  deploymentUpdateVolume,
} from './actions/index.js';

import type { DeploymentManagerClient } from '../../../client/deployment-manager/index.js';
import type { DeploymentState, DeploymentVolumes } from '../types.js';

/**
 * Creates the `deployment.volumes` API for managing persistent S3 volumes on a
 * confidential deployment, mirroring `deployment.ssh`.
 */
export function createDeploymentVolumes(
  client: DeploymentManagerClient,
  state: DeploymentState,
): DeploymentVolumes {
  return {
    list: async () => {
      const { volumes } = await deploymentGetVolumes(client, state);
      return volumes;
    },
    add: (body) => deploymentAddVolume(body, client, state),
    update: (name, body) => deploymentUpdateVolume(name, body, client, state),
    remove: (name) => deploymentRemoveVolume(name, client, state),
  };
}
