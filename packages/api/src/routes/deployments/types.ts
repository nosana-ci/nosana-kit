import type {
  JobDefinition,
} from '@nosana/types';
import type { components, paths } from '../../client/deployment-manager/schema.js';
import type { StreamLifecycleHandlers, StreamSubscription } from '../../types.js';
import type { NodeJobApi } from '../node/types.js';

// Re-export types from @nosana/types for reuse
export type { JobDefinition } from '@nosana/types';

export type JobResults = components['schemas']['JobResults'];

// Deployment state with Date objects instead of strings
export type DeploymentState = Omit<components['schemas']['Deployment'], "updated_at" | "created_at"> & {
  updated_at: Date;
  created_at: Date;
}

/**
 * Node requirements: metric key → required value. A number is a minimum, a
 * string or boolean must match exactly, and a list is any of its values, e.g.
 * `{ name: ['NVIDIA GeForce RTX 4090', 'NVIDIA GeForce RTX 5090'], ram_gb: 64 }`.
 */
export type DeploymentRequirements = NonNullable<DeploymentState['requirements']>;

// Type alias for creating deployments (from OpenAPI schema)
export type DeploymentCreateBody = components['schemas']['DeploymentCreateBody'];

export type CreateDeployment = Omit<DeploymentCreateBody, 'job_definition'> & {
  job_definition: JobDefinition;
};

// Pagination type from API (internal use)
export type PaginationMeta = {
  cursor_next: string | null;
  cursor_prev: string | null;
  total_items: number;
};

// Generic paginated result with navigation methods
export type PaginatedResult<T> = T & {
  total_items: number;
  nextPage: (() => Promise<PaginatedResult<T>>) | null;
  previousPage: (() => Promise<PaginatedResult<T>>) | null;
}

// Specific paginated result types
export type DeploymentListResult = PaginatedResult<{ deployments: Deployment[] }>;
export type ApiDeploymentListResult = PaginatedResult<{ deployments: ApiDeployment[] }>;
export type JobListResult = PaginatedResult<{ jobs: DeploymentJobItem[] }>;
/**
 * A deployment job with its node job API attached (`ssh`, `terminal`, …). On a
 * list item the node methods are optional, since a job that has not been
 * scheduled onto a node yet cannot be reached.
 */
export type DeploymentNodeJob = DeploymentJob & NodeJobApi;
export type DeploymentJobItemWithNode = DeploymentJobItem & Partial<NodeJobApi>;
export type NodeJobListResult = PaginatedResult<{ jobs: DeploymentJobItemWithNode[] }>;
export type EventListResult = PaginatedResult<{ events: DeploymentEventItem[] }>;
export type RevisionListResult = PaginatedResult<{ revisions: DeploymentRevisionItem[] }>;
export type TaskListResult = PaginatedResult<{ tasks: DeploymentTaskItem[] }>;

// Pagination query parameters
export type PaginationParams = {
  cursor?: string;
  limit?: 10 | 20 | 50 | 100;
  sort_order?: 'asc' | 'desc';
};

// Response types for the new endpoints
export type DeploymentJobs = paths['/deployments/{deployment}/jobs']['get']['responses']['200']['content']['application/json'];
export type DeploymentRevisions = paths['/deployments/{deployment}/revisions']['get']['responses']['200']['content']['application/json'];
export type DeploymentEvents = paths['/deployments/{deployment}/events']['get']['responses']['200']['content']['application/json'];
export type DeploymentTasks = paths['/deployments/{deployment}/tasks']['get']['responses']['200']['content']['application/json'];

export interface TopupVaultOptions {
  SOL?: number;
  NOS?: number;
  lamports?: boolean;
}

/**
 * Vault interface for managing deployment funding.
 * NOTE: Implementation will be provided by @nosana/kit
 */
export interface Vault {
  address: string;
  created_at?: Date;
  getBalance: () => Promise<{ SOL: number; NOS: number }>;
  topup: (options: TopupVaultOptions) => Promise<void>;
  withdraw: () => Promise<void>;
}

// Type for deployment job response
export type DeploymentJob = paths['/deployments/{deployment}/jobs/{job}']['get']['responses']['200']['content']['application/json'];

export type DeploymentsSearchParams = paths['/deployments']['get']['parameters']['query'];
export type DeploymentJobsSearchParams = paths['/deployments/{deployment}/jobs']['get']['parameters']['query'];
export type DeploymentEventsSearchParams = paths['/deployments/{deployment}/events']['get']['parameters']['query'];
export type DeploymentRevisionsSearchParams = paths['/deployments/{deployment}/revisions']['get']['parameters']['query'];
export type DeploymentAuthHeaderParams = paths['/deployments/{deployment}/header']['get']['parameters']['query'];
export type DeploymentDuplicateOptions = NonNullable<paths['/deployments/{deployment}/duplicate']['post']['requestBody']>['content']['application/json'];
export type DeploymentSshKeys = paths['/deployments/{deployment}/ssh-keys']['get']['responses']['200']['content']['application/json'];
export type DeploymentSshKeysBody = paths['/deployments/{deployment}/ssh-keys']['post']['requestBody']['content']['application/json'];
export type DeploymentSshKeysResult = paths['/deployments/{deployment}/ssh-keys']['post']['responses']['200']['content']['application/json'];
export type DeploymentVolumesResponse = paths['/deployments/{deployment}/volumes']['get']['responses']['200']['content']['application/json'];
export type DeploymentVolume = DeploymentVolumesResponse['volumes'][number];
export type DeploymentAttachVolumeBody = paths['/deployments/{deployment}/volumes']['post']['requestBody']['content']['application/json'];
export type DeploymentUpdateVolumeBody = NonNullable<paths['/deployments/{deployment}/volumes/{name}']['patch']['requestBody']>['content']['application/json'];
export type DeploymentVolumeMutationResult = paths['/deployments/{deployment}/volumes']['post']['responses']['200']['content']['application/json'];
export type DeploymentVolumeDetachResult = paths['/deployments/{deployment}/volumes/{name}']['delete']['responses']['200']['content']['application/json'];
export type DeploymentVolumeJobResult = DeploymentVolumeMutationResult['jobs'][number];

// Item types extracted from paginated responses
export type DeploymentJobItem = DeploymentJobs['jobs'][number];
export type DeploymentRevisionItem = DeploymentRevisions['revisions'][number];
export type DeploymentEventItem = DeploymentEvents['events'][number];
export type DeploymentTaskItem = DeploymentTasks['tasks'][number];

/**
 * One frame of `GET /deployments/{deployment}/stream`, discriminated by `type`.
 *
 * The stream opens with the deployment, its active jobs and its outstanding
 * tasks, then emits changes as they happen.
 */
export type DeploymentStreamEvent =
  components['schemas']['DeploymentStreamEvent'];

/** One kind of frame, selected from the union by its `type`. */
export type DeploymentStreamEventOf<T extends DeploymentStreamEvent['type']> =
  Extract<DeploymentStreamEvent, { type: T }>;

export type DeploymentStreamSubscription = StreamSubscription;

/** What a caller wants to hear about while streaming a deployment. */
export type DeploymentStreamHandlers = StreamLifecycleHandlers & {
  onDeployment?: (event: DeploymentStreamEventOf<'deployment'>) => void;
  onJob?: (event: DeploymentStreamEventOf<'job'>) => void;
  /** A new entry in the deployment's event log. */
  onEvent?: (event: DeploymentStreamEventOf<'event'>) => void;
  onTask?: (event: DeploymentStreamEventOf<'task'>) => void;
  /**
   * One of the deployment's endpoints and whether it currently answers. Sent for
   * every endpoint on open, then whenever reachability changes — several ports of
   * one op share a tunnel and so are restated together.
   */
  onEndpoint?: (event: DeploymentStreamEventOf<'endpoint'>) => void;
  /**
   * The authoritative set of the deployment's active jobs, by id, sent once when
   * the stream opens (ahead of the per-job frames). Prune any active job still
   * shown whose id is absent here: a completion missed while disconnected is not
   * replayed as a `job` frame, so this is the only signal that it is gone.
   */
  onJobs?: (event: DeploymentStreamEventOf<'jobs'>) => void;
};

/** SSH key management for a deployment's jobs, under `deployment.ssh`. */
export type DeploymentSsh = {
  /** The SSH public keys currently granted access to the deployment's jobs. */
  keys: () => Promise<string[]>;
  /**
   * Grant one or more OpenSSH public keys access. Keys already present are left
   * as they are: a key is identified by its type and material, so a differing
   * comment does not add it twice.
   */
  add: (publicKeys: string | string[]) => Promise<DeploymentSshKeysResult>;
  /**
   * Revoke one or more OpenSSH public keys. A key is identified by its type and
   * material, so a differing comment still revokes it; access is removed from
   * every running job at once, not only when a job restarts.
   */
  remove: (publicKeys: string | string[]) => Promise<DeploymentSshKeysResult>;
};

/** Persistent S3 volume management for a deployment's jobs, under `deployment.volumes`. */
export type DeploymentVolumes = {
  /** Persistent volumes currently attached to the deployment (credentials redacted). */
  list: () => Promise<DeploymentVolume[]>;
  /**
   * Attach a persistent S3 volume to a confidential deployment and hot-mount it
   * on every currently running job, at each op's target (see
   * `hotVolumeTargetProblem`). Newly started jobs also receive the volume
   * automatically.
   */
  add: (body: DeploymentAttachVolumeBody) => Promise<DeploymentVolumeMutationResult>;
  /**
   * Update an attached volume's S3 configuration and/or per-op targeting and
   * hot-swap the change on every running job.
   */
  update: (
    name: string,
    body: DeploymentUpdateVolumeBody,
  ) => Promise<DeploymentVolumeMutationResult>;
  /**
   * Detach a persistent volume from the deployment and flush/unmount it from
   * every running job.
   */
  remove: (name: string) => Promise<DeploymentVolumeDetachResult>;
};

// API deployment (with API key auth) - no vault
export type ApiDeployment = DeploymentState & {
  start: () => Promise<void>;
  stop: () => Promise<void>;
  archive: () => Promise<void>;
  delete: () => Promise<void>;
  getTasks: (searchParams?: PaginationParams) => Promise<TaskListResult>;
  /**
   * One of the deployment's jobs, with the node job API (`ssh`, `terminal`,
   * `definition`, `logs`, …) attached — authorized by the deployment manager
   * signing on the deployment's behalf, so `(await getJob(id)).ssh.add(key)`
   * works without a local wallet.
   */
  getJob: (job: string) => Promise<DeploymentNodeJob>;
  /** The deployment's jobs; each job that has a node carries its node job API (`ssh`, `terminal`, …). */
  getJobs: (searchParams?: DeploymentJobsSearchParams) => Promise<NodeJobListResult>;
  getRevisions: (searchParams?: DeploymentRevisionsSearchParams) => Promise<RevisionListResult>;
  getEvents: (searchParams?: DeploymentEventsSearchParams) => Promise<EventListResult>;
  /** Stream changes over server-sent events; close it to stop. */
  stream: (handlers: DeploymentStreamHandlers) => DeploymentStreamSubscription;
  generateAuthHeader: (query?: DeploymentAuthHeaderParams) => Promise<string>;
  /** A job's timestamped node header: the stored one while still valid, else from one bulk signing shared by concurrent callers. */
  generateJobAuthHeader: (job: string) => Promise<string>;
  /** Sign every running job's header in one request, shared by concurrent callers, and store them for the jobs' node calls. */
  generateAllJobAuthHeaders: () => Promise<Record<string, string>>;
  ssh: DeploymentSsh;
  volumes: DeploymentVolumes;
  createRevision: (jobDefinition: JobDefinition) => Promise<void>;
  updateActiveRevision: (revision: number) => Promise<void>;
  updateReplicaCount: (replicas: number) => Promise<void>;
  updateTimeout: (timeout: number | null) => Promise<void>;
  updateSchedule: (schedule: string) => Promise<void>;
  updateName: (name: string) => Promise<void>;
  updateMarket: (market: string) => Promise<void>;
  /**
   * Replace the node requirements, or clear them with null, together with the market
   * that serves them. Omit the market (or pass null) to post across markets: each job
   * goes to the cheapest PREMIUM market with a node that meets the requirements.
   */
  updateRequirements: (requirements: DeploymentState['requirements'], market?: string | null) => Promise<void>;
  /** Copy this deployment into a new one; the source is left untouched. */
  duplicate: (options?: DeploymentDuplicateOptions) => Promise<ApiDeployment>;
};

// Full deployment (with signer auth) - includes vault
export type Deployment = Omit<ApiDeployment, 'duplicate'> & {
  vault: Vault;
  /** Copy this deployment into a new one; the source is left untouched. */
  duplicate: (options?: DeploymentDuplicateOptions) => Promise<Deployment>;
};

// Deployments API interface (with signer auth - includes vault)
export interface DeploymentsApi {
  create: (deploymentBody: CreateDeployment) => Promise<Deployment>;
  get: (deployment: string) => Promise<Deployment>;
  list: (searchParams?: DeploymentsSearchParams) => Promise<DeploymentListResult>;
  pipe: (
    deploymentIDorCreateObject: string | CreateDeployment,
    ...actions: Array<(deployment: Deployment) => Promise<void> | void>
  ) => Promise<Deployment>;
  getJobDefinition: (job: string) => Promise<JobDefinition>;
  submitJobResults: (job: string, results: JobResults) => Promise<void>;
  vaults: {
    create: () => Promise<Vault>;
    list: () => Promise<Vault[]>;
  }
}

// API-only Deployments interface (with API key auth - no vault)
export interface ApiDeploymentsApi {
  create: (deploymentBody: CreateDeployment) => Promise<ApiDeployment>;
  get: (deployment: string) => Promise<ApiDeployment>;
  list: (searchParams?: DeploymentsSearchParams) => Promise<ApiDeploymentListResult>;
  pipe: (
    deploymentIDorCreateObject: string | CreateDeployment,
    ...actions: Array<(deployment: ApiDeployment) => Promise<void> | void>
  ) => Promise<ApiDeployment>;
  getJobDefinition: (job: string) => Promise<JobDefinition>;
  submitJobResults: (job: string, results: JobResults) => Promise<void>;
}
