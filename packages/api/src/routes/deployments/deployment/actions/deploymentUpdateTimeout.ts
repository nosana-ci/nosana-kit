import { errorFormatter } from '../../../../utils/errorFormatter.js';

import type { DeploymentManagerClient } from '../../../../client/deployment-manager/index.js';
import type { DeploymentState } from '../../types.js';

/**
 * @param timeout Timeout in minutes (at least 1), or null to unset timeout on INFINITE / SIMPLE-EXTEND deployments
 * @throws Error if a numeric timeout is less than 1 minute
 * @throws Error if there is an error updating the timeout
 * @returns Promise<void>
 * @description Updates the timeout for the deployment.
 * Pass null on INFINITE or SIMPLE-EXTEND deployments so jobs extend indefinitely until stopped.
 */
export async function deploymentUpdateTimeout(
  timeout: number | null,
  client: DeploymentManagerClient,
  state: DeploymentState,
): Promise<void> {
  if (timeout !== null && timeout < 1) {
    throw new Error('Timeout must be at least 1 minute');
  }

  const { data, error } = await client.PATCH(
    '/deployments/{deployment}/update-timeout',
    {
      params: { path: { deployment: state.id } },
      body: { timeout },
    },
  );

  if (error || !data) {
    throw errorFormatter('Error updating deployment timeout', error);
  }

  Object.assign(state, {
    timeout: data.timeout ?? undefined,
    updated_at: new Date(data.updated_at),
  });
}
