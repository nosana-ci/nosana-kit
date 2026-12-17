import { SIDECAR_RECHECK_MS } from './jobRuntime.js';
import { requireNodeAuthorization } from './actions/authorization.js';

import type { NodeClient } from '../../client/node/index.js';
import type { ApiError } from '../../utils/errorFormatter.js';
import type { NodeJobContext } from './types.js';

export const JOB_RUNTIME_UNAVAILABLE_CODE = 'JOB_RUNTIME_UNAVAILABLE';

/**
 * Resolves the job runtime sidecar client for routes that are served exclusively
 * on the sidecar (such as `/files*` and `/volumes*`) and never fall back to the
 * node host. Rejects with a `503 JOB_RUNTIME_UNAVAILABLE` {@link ApiError} when
 * no sidecar is running for the job.
 */
export async function requireSidecarClient(
  context: NodeJobContext,
  feature: string,
  signal?: AbortSignal,
): Promise<NodeClient> {
  signal?.throwIfAborted();
  requireNodeAuthorization(context);

  const runtime = await context.runtimeClient();
  signal?.throwIfAborted();

  if (runtime.connection.baseUrl === context.client.connection.baseUrl) {
    const err = new Error(
      `${feature} unavailable: job runtime sidecar is not available on this node`,
    ) as ApiError;
    err.statusCode = 503;
    err.code = JOB_RUNTIME_UNAVAILABLE_CODE;
    err.retryAfter = Math.ceil(SIDECAR_RECHECK_MS / 1000);
    throw err;
  }

  return runtime;
}
