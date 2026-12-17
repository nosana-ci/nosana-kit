import type { Mock } from 'vitest';
import { deploymentGetVolumes } from '../deploymentGetVolumes.js';
import type { DeploymentState } from '../../../types.js';

describe('deploymentGetVolumes', () => {
  const mockClient = global.TEST_MOCK_CLIENT;
  const mockState: DeploymentState = {
    ...global.TEST_MOCK_DEPLOYMENT,
    updated_at: new Date(global.TEST_MOCK_DEPLOYMENT.updated_at),
    created_at: new Date(global.TEST_MOCK_DEPLOYMENT.created_at),
  };

  const volumesResponse = {
    volumes: [
      {
        id: 'vol-1',
        name: 'checkpoints',
        provider: 'byo' as const,
        type: 's3' as const,
        bucket: 'my-bucket/checkpoints',
        region: 'us-east-1',
        created_at: '2026-12-17T12:00:00.000Z',
        updated_at: '2026-12-17T12:00:00.000Z',
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (mockClient.GET as Mock).mockResolvedValue({ data: volumesResponse, error: null });
  });

  it('fetches the deployment volumes', async () => {
    const result = await deploymentGetVolumes(mockClient, mockState);

    expect(mockClient.GET).toHaveBeenCalledWith('/deployments/{deployment}/volumes', {
      params: { path: { deployment: mockState.id } },
    });
    expect(result).toEqual(volumesResponse);
  });

  it('throws a formatted error when the request fails', async () => {
    (mockClient.GET as Mock).mockResolvedValue({ data: null, error: { message: 'Not found' } });

    await expect(deploymentGetVolumes(mockClient, mockState)).rejects.toThrow(
      'Error getting deployment volumes',
    );
  });
});
