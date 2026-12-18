import type { Mock } from 'vitest';
import { deploymentAddVolume } from '../deploymentAddVolume.js';
import type { DeploymentAttachVolumeBody, DeploymentState } from '../../../types.js';

describe('deploymentAddVolume', () => {
  const mockClient = global.TEST_MOCK_CLIENT;
  const mockState: DeploymentState = {
    ...global.TEST_MOCK_DEPLOYMENT,
    updated_at: new Date(global.TEST_MOCK_DEPLOYMENT.updated_at),
    created_at: new Date(global.TEST_MOCK_DEPLOYMENT.created_at),
  };

  const body: DeploymentAttachVolumeBody = {
    name: 'checkpoints',
    volume: {
      type: 's3',
      bucket: 'my-bucket/checkpoints',
      IAM: {
        REGION: 'us-east-1',
        ACCESS_KEY_ID: 'AKIAEXAMPLE',
        SECRET_ACCESS_KEY: 'secret-example',
      },
    },
    ops: [{ id: 'trainer', target: '/home/checkpoints', readonly: false }],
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
      updated_at: '2026-12-17T12:00:00.000Z',
    },
    updated_at: '2026-12-17T12:00:00.000Z',
    jobs: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (mockClient.POST as Mock).mockResolvedValue({ data: responsePayload, error: null });
  });

  it('posts the volume to attach and returns the summary and job results', async () => {
    const result = await deploymentAddVolume(body, mockClient, mockState);

    expect(mockClient.POST).toHaveBeenCalledWith('/deployments/{deployment}/volumes', {
      params: { path: { deployment: mockState.id } },
      body,
    });
    expect(result).toEqual(responsePayload);
  });

  it('throws a formatted error when the request fails', async () => {
    (mockClient.POST as Mock).mockResolvedValue({ data: null, error: { message: 'Conflict' } });

    await expect(deploymentAddVolume(body, mockClient, mockState)).rejects.toThrow(
      'Error adding deployment volume',
    );
  });
});
