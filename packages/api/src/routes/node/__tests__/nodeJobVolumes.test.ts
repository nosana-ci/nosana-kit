import createClient from 'openapi-fetch';
import { Mock, vi } from 'vitest';

import { createMockClient } from '../../../../tests/mockFactory.js';
import { isNosanaApiError } from '../../../utils/errorFormatter.js';
import { JOB_RUNTIME_UNAVAILABLE_CODE } from '../sidecar.js';
import { JOB, NODE, nodeApi } from './fixtures.js';

import type { NodeMountedVolume, NodeMountVolumeRequest } from '../types.js';

const NODE_URL = `https://${NODE}.node.k8s.dev.nos.ci`;
const SIDECAR_URL = `https://${JOB}.node.k8s.dev.nos.ci`;

const MOUNTED_VOLUME: NodeMountedVolume = {
  name: 'checkpoints',
  type: 's3',
  mountedAt: '2026-12-17T12:00:00.000Z',
  ops: [
    {
      id: 'trainer',
      target: 'checkpoints',
      path: '/mnt/nosana/volumes/checkpoints',
      readonly: false,
    },
  ],
};

const MOUNT_REQUEST: NodeMountVolumeRequest = {
  name: 'checkpoints',
  volume: {
    type: 's3',
    bucket: 'my-bucket/checkpoints',
    url: 'https://acct.r2.cloudflarestorage.com',
    IAM: {
      REGION: 'auto',
      ACCESS_KEY_ID: 'AKIAEXAMPLE',
      SECRET_ACCESS_KEY: 'secret-example',
    },
  },
  ops: [{ id: 'trainer', target: 'checkpoints', readonly: false }],
};

let nodeClient: ReturnType<typeof createMockClient>;
let sidecarClient: ReturnType<typeof createMockClient>;

function stubSidecarCheck(present: boolean) {
  const fetchMock = vi.fn(async () =>
    present ? new Response(JSON.stringify(JOB)) : new Response('Not Found', { status: 404 }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  nodeClient = createMockClient();
  sidecarClient = createMockClient();
  (createClient as Mock).mockImplementation(({ baseUrl }: { baseUrl: string }) => {
    if (baseUrl === SIDECAR_URL) return sidecarClient;
    if (baseUrl === NODE_URL) return nodeClient;
    return createMockClient();
  });
});

afterEach(() => {
  (createClient as Mock).mockImplementation(() => global.TEST_MOCK_CLIENT);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const volumes = (auth?: Parameters<typeof nodeApi>[0]) => nodeApi(auth).job(JOB).volumes;

describe('node job volumes', () => {
  it('rejects with 503 JOB_RUNTIME_UNAVAILABLE when the job has no runtime sidecar', async () => {
    stubSidecarCheck(false);

    try {
      await volumes().list();
      expect.unreachable('Expected 503 error');
    } catch (error) {
      expect(isNosanaApiError(error)).toBe(true);
      if (isNosanaApiError(error)) {
        expect(error.statusCode).toBe(503);
        expect(error.code).toBe(JOB_RUNTIME_UNAVAILABLE_CODE);
        expect(error.retryAfter).toBe(30);
        expect(error.message).toContain('sidecar');
      }
    }

    expect(nodeClient.GET).not.toHaveBeenCalled();
    expect(sidecarClient.GET).not.toHaveBeenCalled();
  });

  it('rejects before probing the sidecar when no authorization signer is configured', async () => {
    const fetchMock = stubSidecarCheck(true);

    await expect(volumes(null).list()).rejects.toThrow(/authorization|signer/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('aborts immediately when given an already-aborted signal', async () => {
    const fetchMock = stubSidecarCheck(true);
    const controller = new AbortController();
    controller.abort(new Error('cancelled'));

    await expect(volumes().list({ signal: controller.signal })).rejects.toThrow('cancelled');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lists mounted volumes from the sidecar', async () => {
    stubSidecarCheck(true);
    (sidecarClient.GET as Mock).mockResolvedValue({
      data: { volumes: [MOUNTED_VOLUME] },
      error: null,
      response: new Response(null, { status: 200 }),
    });
    const controller = new AbortController();

    await expect(volumes().list({ signal: controller.signal })).resolves.toEqual([MOUNTED_VOLUME]);
    expect(sidecarClient.GET).toHaveBeenCalledWith('/volumes', { signal: controller.signal });
    expect(nodeClient.GET).not.toHaveBeenCalled();
  });

  it('mounts a volume and distinguishes HTTP 201 (new) from HTTP 200 (idempotent)', async () => {
    stubSidecarCheck(true);
    (sidecarClient.POST as Mock)
      .mockResolvedValueOnce({
        data: { volume: MOUNTED_VOLUME },
        error: null,
        response: new Response(null, { status: 201 }),
      })
      .mockResolvedValueOnce({
        data: { volume: MOUNTED_VOLUME },
        error: null,
        response: new Response(null, { status: 200 }),
      });

    const jobVolumes = volumes();
    await expect(jobVolumes.mount(MOUNT_REQUEST)).resolves.toEqual({
      volume: MOUNTED_VOLUME,
      alreadyMounted: false,
    });
    await expect(jobVolumes.mount(MOUNT_REQUEST)).resolves.toEqual({
      volume: MOUNTED_VOLUME,
      alreadyMounted: true,
    });
    expect(sidecarClient.POST).toHaveBeenCalledWith('/volumes', {
      body: MOUNT_REQUEST,
      signal: undefined,
    });
  });

  it('unmounts a volume and returns flush status including flushError when present', async () => {
    stubSidecarCheck(true);
    const payload = {
      unmounted: true as const,
      name: 'checkpoints',
      flushed: false,
      flushError: 'flush timed out after 30s',
    };
    (sidecarClient.DELETE as Mock).mockResolvedValue({
      data: payload,
      error: null,
      response: new Response(null, { status: 200 }),
    });

    await expect(volumes().unmount('checkpoints')).resolves.toEqual(payload);
    expect(sidecarClient.DELETE).toHaveBeenCalledWith('/volumes/{name}', {
      params: { path: { name: 'checkpoints' } },
      signal: undefined,
    });
  });

  it('formats error responses from list, mount, and unmount', async () => {
    stubSidecarCheck(true);
    (sidecarClient.GET as Mock).mockResolvedValue({
      data: undefined,
      error: { error: 'Dynamic volume provider is not available' },
      response: new Response(null, { status: 503 }),
    });
    (sidecarClient.POST as Mock).mockResolvedValue({
      data: undefined,
      error: { error: 'Volume "checkpoints" is already mounted with a different configuration' },
      response: new Response(null, { status: 409 }),
    });
    (sidecarClient.DELETE as Mock).mockResolvedValue({
      data: undefined,
      error: { error: 'Volume "missing" is not mounted' },
      response: new Response(null, { status: 404 }),
    });

    const jobVolumes = volumes();
    await expect(jobVolumes.list()).rejects.toThrow('Failed to list mounted job volumes');
    await expect(jobVolumes.mount(MOUNT_REQUEST)).rejects.toMatchObject({
      statusCode: 409,
    });
    await expect(jobVolumes.unmount('missing')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
