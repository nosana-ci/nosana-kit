import {
  deploymentAddSshKeys,
  deploymentGetSshKeys,
  deploymentRemoveSshKeys,
} from './actions/index.js';

import type { DeploymentManagerClient } from '../../../client/deployment-manager/index.js';
import type { DeploymentSsh, DeploymentState } from '../types.js';

/**
 * SSH key management for a deployment's jobs.
 * Keys are stored on the deployment (no new revision or restart) and injected
 * into every job posted from then on. Running jobs are updated in place where
 * their node allows it; check the returned `jobs` for nodes that did not.
 */
export function createDeploymentSsh(
  client: DeploymentManagerClient,
  state: DeploymentState,
): DeploymentSsh {
  return {
    keys: async () => {
      const { public_keys } = await deploymentGetSshKeys(client, state);
      return public_keys;
    },
    add: (publicKeys) => deploymentAddSshKeys(publicKeys, client, state),
    remove: (publicKeys) => deploymentRemoveSshKeys(publicKeys, client, state),
  };
}
