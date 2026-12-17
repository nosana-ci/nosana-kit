import { Mock } from 'vitest';
import { deploymentUpdateTimeout } from '../deploymentUpdateTimeout.js';
import type { DeploymentState } from '../../../types.js';

describe('deploymentUpdateTimeout', () => {
  const mockClient = global.TEST_MOCK_CLIENT;
  let mockState: DeploymentState;

  beforeEach(() => {
    vi.clearAllMocks();
    mockState = {
      ...global.TEST_MOCK_DEPLOYMENT,
      updated_at: new Date(global.TEST_MOCK_DEPLOYMENT.updated_at),
      created_at: new Date(global.TEST_MOCK_DEPLOYMENT.created_at),
    };
  });

  describe('when data is returned', () => {
    beforeEach(() => {
      (mockClient.PATCH as Mock).mockResolvedValue({
        data: {
          timeout: 120,
          updated_at: '2025-01-01T12:00:00.000Z',
        },
        error: null,
      });
    });

    it('should successfully update timeout', async () => {
      await deploymentUpdateTimeout(120, mockClient, mockState);

      expect(mockState.timeout).toBe(120);
      expect(mockState.updated_at).toBeInstanceOf(Date);
      expect(mockState.updated_at.toISOString()).toBe('2025-01-01T12:00:00.000Z');
    });
  });

  test('when timeout is less than 1, it should throw assertion error', async () => {
    await expect(
      deploymentUpdateTimeout(0.5, mockClient, mockState),
    ).rejects.toThrow('Timeout must be at least 1 minute');
  });

  test('when timeout is 0, it should throw assertion error', async () => {
    await expect(
      deploymentUpdateTimeout(0, mockClient, mockState),
    ).rejects.toThrow('Timeout must be at least 1 minute');
  });

  it('should accept timeout of exactly 1', async () => {
    (mockClient.PATCH as Mock).mockResolvedValue({
      data: {
        timeout: 1,
        updated_at: '2025-01-01T12:00:00.000Z',
      },
      error: null,
    });

    await deploymentUpdateTimeout(1, mockClient, mockState);

    expect(mockState.timeout).toBe(1);
  });

  it('should accept null timeout to unset it', async () => {
    (mockClient.PATCH as Mock).mockResolvedValue({
      data: {
        timeout: null,
        updated_at: '2025-01-01T12:00:00.000Z',
      },
      error: null,
    });

    await deploymentUpdateTimeout(null, mockClient, mockState);

    expect(mockClient.PATCH).toHaveBeenCalledWith(
      '/deployments/{deployment}/update-timeout',
      {
        params: { path: { deployment: mockState.id } },
        body: { timeout: null },
      },
    );
    expect(mockState.timeout).toBeUndefined();
  });

  test('when api returns error, it should throw formatted error', async () => {
    (mockClient.PATCH as Mock).mockResolvedValue({
      data: null,
      error: { message: 'Server error' },
    });

    await expect(
      deploymentUpdateTimeout(120, mockClient, mockState),
    ).rejects.toThrow('Error updating deployment timeout');
  });

  test('when api returns no data, it should throw formatted error', async () => {
    (mockClient.PATCH as Mock).mockResolvedValue({
      data: null,
      error: null,
    });

    await expect(
      deploymentUpdateTimeout(120, mockClient, mockState),
    ).rejects.toThrow('Error updating deployment timeout');
  });
});

