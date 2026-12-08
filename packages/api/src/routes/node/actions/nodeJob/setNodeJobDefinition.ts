import { errorFormatter } from '../../../../utils/errorFormatter.js';

import type { JobDefinition } from '@nosana/types';
import type { NodeClient } from '../../../../client/node/index.js';
import type { NodeJobRequestOptions } from '../../types.js';

/** Sets a job's definition: delivers the initial definition while waiting, or replaces it mid-job. */
export async function setNodeJobDefinition(
  runtimeClient: () => Promise<NodeClient>,
  job: string,
  definition: JobDefinition,
  { signal }: NodeJobRequestOptions = {},
): Promise<void> {
  const client = await runtimeClient();
  const { data, error, response } = await client.POST('/job/{job}/job-definition', {
    params: { path: { job } },
    body: definition,
    signal,
  });
  if ((error !== undefined && error !== null) || data === undefined) {
    throw errorFormatter('Failed to set job definition', error, response);
  }
}
