import type { Mock } from 'vitest';
import { deploymentUpdateVolume } from '../deploymentUpdateVolume.js';
import type { DeploymentState, DeploymentUpdateVolumeBody } from '../../../types.js';

describe('deploymentUpdateVolume', () => {
  const mockClient = global.TEST_MOCK_CLIENT;
  const mockState: DeploymentState = {
    ...global.TEST_MOCK_DEPLOYMENT,
    updated_at: new Date(global.TEST_MOCK_DEPLOYMENT.updated_at),
    created_at: new Date(global.TEST_MOCK_DEPLOYMENT.created_at),
  };

  const body: DeploymentUpdateVolumeBody = {
    ops: [{ id: 'trainer', target: '/data-ro', readonly: true }],
  };

  const responsePayload = {
    volume: {
      id: 'vol-1',
      name: 'checkpoints',
      provider: 'byo' as const,
      type: 's3' as const,
      bucket: 'my-bucket/checkpoints',
      region: 'us-east-1',
      ops: body.ops,
      created_at: '2026-12-17T12:00:00.000Z',
      updated_at: '2026-12-17T12:05:00.000Z',
    },
    updated_at: '2026-12-17T12:05:00.000Z',
    jobs: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (mockClient.PATCH as Mock).mockResolvedValue({ data: responsePayload, error: null });
  });

  it('patches the named volume and returns the updated summary and job results', async () => {
    const result = await deploymentUpdateVolume('checkpoints', body, mockClient, mockState);

    expect(mockClient.PATCH).toHaveBeenCalledWith('/deployments/{deployment}/volumes/{name}', {
      params: { path: { deployment: mockState.id, name: 'checkpoints' } },
      body,
    });
    expect(result).toEqual(responsePayload);
  });

  it('throws a formatted error when the request fails', async () => {
    (mockClient.PATCH as Mock).mockResolvedValue({ data: null, error: { message: 'Bad request' } });

    await expect(
      deploymentUpdateVolume('checkpoints', body, mockClient, mockState),
    ).rejects.toThrow('Error updating deployment volume');
  });
});
