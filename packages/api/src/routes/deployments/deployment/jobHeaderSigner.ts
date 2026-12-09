import { createJobHeaderStore, type JobHeaderStore } from './jobHeaderStore.js';

/** The deployment manager's two ways to sign job headers. */
export type JobHeaderRequests = {
  /** A header for each of the deployment's running jobs, keyed by job address. */
  signAll: () => Promise<Record<string, string>>;
  /** A header for one job. */
  signOne: (job: string) => Promise<string>;
};

export type JobHeaderSigner = {
  /**
   * The job's stored header while it is valid. Otherwise every running job is
   * signed in one bulk request, and the job is signed on its own only when the
   * bulk headers lack it (it has only just started).
   */
  header: (job: string, requests: JobHeaderRequests) => Promise<string>;
  /** Signs every running job's header in one request and stores them. */
  signAll: (requests: JobHeaderRequests) => Promise<Record<string, string>>;
};

/**
 * Job headers for one deployment, signed through its deployment manager.
 * Callers that ask while a signing is in flight share it instead of starting
 * another: each one is a signing on the deployment manager, so a page whose
 * feeds all miss at once must not multiply them.
 */
export function createJobHeaderSigner(store: JobHeaderStore = createJobHeaderStore()): JobHeaderSigner {
  let signingAll: Promise<Record<string, string>> | undefined;
  const signingOne = new Map<string, Promise<string>>();

  const signAll = (requests: JobHeaderRequests) => {
    signingAll ??= requests
      .signAll()
      .then((headers) => {
        for (const [job, header] of Object.entries(headers)) store.set(job, header);
        return headers;
      })
      .finally(() => {
        signingAll = undefined;
      });
    return signingAll;
  };

  const signOne = (job: string, requests: JobHeaderRequests) => {
    let signing = signingOne.get(job);
    if (!signing) {
      signing = requests
        .signOne(job)
        .then((header) => {
          store.set(job, header);
          return header;
        })
        .finally(() => signingOne.delete(job));
      signingOne.set(job, signing);
    }
    return signing;
  };

  const header = async (job: string, requests: JobHeaderRequests) => {
    const stored = store.get(job);
    if (stored) return stored;
    // A failed bulk signing is not the end: the job is then signed on its own,
    // and that request reports its own failure.
    await signAll(requests).catch(() => undefined);
    return store.get(job) ?? signOne(job, requests);
  };

  return { header, signAll };
}

/**
 * Signers outlive the deployment objects that use them: callers commonly
 * re-fetch a deployment (`deployments.get`) while its jobs keep streaming, so a
 * signer is kept per shared deployment-manager client and deployment id.
 */
const signers = new WeakMap<object, Map<string, JobHeaderSigner>>();

export function jobHeaderSignerFor(client: object, deploymentId: string): JobHeaderSigner {
  let byDeployment = signers.get(client);
  if (!byDeployment) {
    byDeployment = new Map();
    signers.set(client, byDeployment);
  }
  let signer = byDeployment.get(deploymentId);
  if (!signer) {
    signer = createJobHeaderSigner();
    byDeployment.set(deploymentId, signer);
  }
  return signer;
}
