import type { Mock } from 'vitest';
import { deploymentRemoveVolume } from '../deploymentRemoveVolume.js';
import type { DeploymentState } from '../../../types.js';

describe('deploymentRemoveVolume', () => {
  const mockClient = global.TEST_MOCK_CLIENT;
  const mockState: DeploymentState = {
    ...global.TEST_MOCK_DEPLOYMENT,
    updated_at: new Date(global.TEST_MOCK_DEPLOYMENT.updated_at),
    created_at: new Date(global.TEST_MOCK_DEPLOYMENT.created_at),
  };

  const responsePayload = {
    name: 'checkpoints',
    updated_at: '2026-12-17T12:10:00.000Z',
    jobs: [
      {
        job: 'job-1',
        node: 'node-1',
        status: 'unmounted' as const,
        flushed: true,
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (mockClient.DELETE as Mock).mockResolvedValue({ data: responsePayload, error: null });
  });

  it('deletes the named volume and returns per-job unmount outcomes', async () => {
    const result = await deploymentRemoveVolume('checkpoints', mockClient, mockState);

    expect(mockClient.DELETE).toHaveBeenCalledWith('/deployments/{deployment}/volumes/{name}', {
      params: { path: { deployment: mockState.id, name: 'checkpoints' } },
    });
    expect(result).toEqual(responsePayload);
  });

  it('throws a formatted error when the request fails', async () => {
    (mockClient.DELETE as Mock).mockResolvedValue({ data: null, error: { message: 'Not found' } });

    await expect(deploymentRemoveVolume('checkpoints', mockClient, mockState)).rejects.toThrow(
      'Error removing deployment volume',
    );
  });
});
