import { vi, type Mock } from 'vitest';
import { createDeployment } from '../createDeployment.js';
import * as actions from '../actions/index.js';

vi.mock('../actions/index.js', () => ({
  deploymentStop: vi.fn(),
  deploymentStart: vi.fn(),
  deploymentArchive: vi.fn(),
  deploymentUpdateReplicaCount: vi.fn(),
  deploymentGetTasks: vi.fn().mockResolvedValue([]),
  deploymentGetSshKeys: vi.fn().mockResolvedValue({
    public_keys: ['ssh-ed25519 AAAA test@example.com'],
  }),
  deploymentAddSshKeys: vi.fn().mockResolvedValue({
    public_keys: ['ssh-ed25519 AAAA test@example.com'],
    updated_at: '2026-08-26T12:00:00.000Z',
    jobs: [],
  }),
  deploymentRemoveSshKeys: vi.fn().mockResolvedValue({
    public_keys: [],
    updated_at: '2026-08-26T12:00:00.000Z',
    jobs: [],
  }),
  deploymentGetVolumes: vi.fn().mockResolvedValue({
    volumes: [
      {
        id: 'vol-1',
        name: 'checkpoints',
        provider: 'byo',
        type: 's3',
        bucket: 'my-bucket',
        region: 'us-east-1',
        created_at: '2026-12-17T12:00:00.000Z',
        updated_at: '2026-12-17T12:00:00.000Z',
      },
    ],
  }),
  deploymentAddVolume: vi.fn().mockResolvedValue({
    volume: {
      id: 'vol-1',
      name: 'checkpoints',
      provider: 'byo',
      type: 's3',
      bucket: 'my-bucket',
      region: 'us-east-1',
      created_at: '2026-12-17T12:00:00.000Z',
      updated_at: '2026-12-17T12:00:00.000Z',
    },
    updated_at: '2026-12-17T12:00:00.000Z',
    jobs: [],
  }),
  deploymentUpdateVolume: vi.fn().mockResolvedValue({
    volume: {
      id: 'vol-1',
      name: 'checkpoints',
      provider: 'byo',
      type: 's3',
      bucket: 'my-bucket',
      region: 'us-east-1',
      created_at: '2026-12-17T12:00:00.000Z',
      updated_at: '2026-12-17T12:05:00.000Z',
    },
    updated_at: '2026-12-17T12:05:00.000Z',
    jobs: [],
  }),
  deploymentRemoveVolume: vi.fn().mockResolvedValue({
    name: 'checkpoints',
    updated_at: '2026-12-17T12:10:00.000Z',
    jobs: [],
  }),
  deploymentUpdateTimeout: vi.fn(),
  deploymentCreateNewRevision: vi.fn(),
  deploymentUpdateActiveRevision: vi.fn(),
  deploymentUpdateSchedule: vi.fn(),
  deploymentGenerateAuthHeader: vi.fn().mockResolvedValue('auth-header'),
  deploymentGetAllJobHeaders: vi.fn().mockResolvedValue({}),
  deploymentGetJob: vi.fn().mockResolvedValue({ id: 'job-id' }),
  deploymentGetJobs: vi.fn().mockResolvedValue({ jobs: [], total_items: 0, nextPage: null, previousPage: null }),
  deploymentUpdateMarket: vi.fn(),
  deploymentUpdateRequirements: vi.fn(),
  deploymentDuplicate: vi.fn(),
}));


vi.mock('../createVault.js', () => ({
  createVault: vi.fn(() => ({
    address: 'vault-address',
    getBalance: vi.fn(),
    topup: vi.fn(),
    withdraw: vi.fn(),
  })),
}));

describe('createDeployment', () => {
  it('should create a deployment with all methods', () => {
    const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

    expect(deployment.id).toBe('8hP5WVzxX8qQE9s6J7BkUxEsb1vQD5viiEZ1pKVXSQFH');
    expect(deployment.start).toBeTypeOf('function');
    expect(deployment.stop).toBeTypeOf('function');
    expect(deployment.archive).toBeTypeOf('function');
    expect(deployment.getTasks).toBeTypeOf('function');
    expect(deployment.getJob).toBeTypeOf('function');
    expect(deployment.generateAuthHeader).toBeTypeOf('function');
    expect(deployment.ssh.keys).toBeTypeOf('function');
    expect(deployment.ssh.add).toBeTypeOf('function');
    expect(deployment.ssh.remove).toBeTypeOf('function');
    expect(deployment.volumes.list).toBeTypeOf('function');
    expect(deployment.volumes.add).toBeTypeOf('function');
    expect(deployment.volumes.update).toBeTypeOf('function');
    expect(deployment.volumes.remove).toBeTypeOf('function');
    expect(deployment.createRevision).toBeTypeOf('function');
    expect(deployment.updateReplicaCount).toBeTypeOf('function');
    expect(deployment.updateActiveRevision).toBeTypeOf('function');
    expect(deployment.updateTimeout).toBeTypeOf('function');
    expect(deployment.updateSchedule).toBeTypeOf('function');
    expect(deployment.updateMarket).toBeTypeOf('function');
    expect(deployment.updateRequirements).toBeTypeOf('function');
    expect(deployment.duplicate).toBeTypeOf('function');
  });

  it('should convert date strings to Date objects', () => {
    const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

    expect(deployment.created_at).toBeInstanceOf(Date);
    expect(deployment.updated_at).toBeInstanceOf(Date);
  });

  test('when hasApiKey is false, it should include vault', () => {
    const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, false);

    expect(deployment.vault).toBeDefined();
    expect(deployment.vault.address).toBe('vault-address');
  });

  test('when hasApiKey is true, vault should not be a Vault object with methods', () => {
    const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

    // vault is preserved from input as string, not converted to Vault object
    expect(typeof (deployment).vault).toBe('string');
  });

  describe('method execution', () => {
    test('when generateAuthHeader method is invoked, it should call generateAuthHeader action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      const result = await deployment.generateAuthHeader();

      expect(actions.deploymentGenerateAuthHeader).toHaveBeenCalledWith(
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
        undefined,
      );
      expect(result).toBe('auth-header');
    });

    test('when getJob is invoked, it calls the action and attaches the node job API', async () => {
      const NODE = '8hP5WVzxX8qQE9s6J7BkUxEsb1vQD5viiEZ1pKVXSQFH';
      (actions.deploymentGetJob as Mock).mockResolvedValueOnce({ node: NODE, jobStatus: 'RUNNING' });

      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);
      const result = await deployment.getJob('job-123');

      expect(actions.deploymentGetJob).toHaveBeenCalledWith(
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        global.TEST_MOCK_DEPLOYMENT.id,
        'job-123',
      );
      // The job's data and its node job API (ssh, terminal, …) are on the one object.
      expect(result.jobStatus).toBe('RUNNING');
      expect(result.node).toBe(NODE);
      expect(result.address).toBe('job-123');
      expect(result.ssh.add).toBeTypeOf('function');
      expect(result.terminal).toBeTypeOf('function');
    });

    test('when getJob returns a job with no assigned node, it throws', async () => {
      (actions.deploymentGetJob as Mock).mockResolvedValueOnce({ node: '' });

      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      await expect(deployment.getJob('job-123')).rejects.toThrow('no assigned node');
    });

    test('when getJobs is invoked, it attaches the node job API to jobs that have a node', async () => {
      const NODE = '8hP5WVzxX8qQE9s6J7BkUxEsb1vQD5viiEZ1pKVXSQFH';
      (actions.deploymentGetJobs as Mock).mockResolvedValueOnce({
        jobs: [
          { job: 'running', node: NODE, state: 'RUNNING' },
          { job: 'queued', node: null, state: 'QUEUED' },
        ],
        total_items: 2,
        nextPage: null,
        previousPage: null,
      });

      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);
      const result = await deployment.getJobs();

      // The running job carries its node job API; the queued one is left as-is.
      expect(result.jobs[0].address).toBe('running');
      expect(result.jobs[0].ssh?.add).toBeTypeOf('function');
      expect(result.jobs[1].state).toBe('QUEUED');
      expect(result.jobs[1].ssh).toBeUndefined();
    });

    test('when ssh.keys is invoked, it should call getSshKeys action and return the keys', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      const result = await deployment.ssh.keys();

      expect(actions.deploymentGetSshKeys).toHaveBeenCalledWith(
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
      expect(result).toEqual(['ssh-ed25519 AAAA test@example.com']);
    });

    test('when ssh.add is invoked, it should call addSshKeys action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);
      const publicKeys = ['ssh-ed25519 AAAA test@example.com'];

      const result = await deployment.ssh.add(publicKeys);

      expect(actions.deploymentAddSshKeys).toHaveBeenCalledWith(
        publicKeys,
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
      expect(result.public_keys).toEqual(publicKeys);
    });

    test('when ssh.remove is invoked, it should call removeSshKeys action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      const result = await deployment.ssh.remove('ssh-ed25519 AAAA test@example.com');

      expect(actions.deploymentRemoveSshKeys).toHaveBeenCalledWith(
        'ssh-ed25519 AAAA test@example.com',
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
      expect(result.public_keys).toEqual([]);
    });

    test('when updateSchedule method is invoked, it should call updateSchedule action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      await deployment.updateSchedule('0 0 * * *');

      expect(actions.deploymentUpdateSchedule).toHaveBeenCalledWith(
        '0 0 * * *',
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
    });

    test('when start method is invoked, it should call start action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      await deployment.start();

      expect(actions.deploymentStart).toHaveBeenCalledWith(
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
    });

    test('when stop method is invoked, it should call stop action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      await deployment.stop();

      expect(actions.deploymentStop).toHaveBeenCalledWith(
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
    });

    test('when archive method is invoked, it should call archive action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      await deployment.archive();

      expect(actions.deploymentArchive).toHaveBeenCalledWith(
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
    });

    test('when getTasks method is invoked, it should call getTasks action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      const result = await deployment.getTasks();

      expect(actions.deploymentGetTasks).toHaveBeenCalledWith(
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
        undefined,
      );
      expect(result).toEqual([]);
    });

    test('when createRevision method is invoked, it should call createRevision action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);
      const jobDefinition = {
        version: '0.1',
        type: 'container',
        ops: [],
        meta: {},
      };

      await deployment.createRevision(jobDefinition);

      expect(actions.deploymentCreateNewRevision).toHaveBeenCalledWith(
        jobDefinition,
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
    });

    test('when updateReplicaCount method is invoked, it should call updateReplicaCount action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      await deployment.updateReplicaCount(3);

      expect(actions.deploymentUpdateReplicaCount).toHaveBeenCalledWith(
        3,
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
    });

    test('when updateActiveRevision method is invoked, it should call updateActiveRevision action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      await deployment.updateActiveRevision(2);

      expect(actions.deploymentUpdateActiveRevision).toHaveBeenCalledWith(
        2,
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
    });

    test('when updateTimeout method is invoked, it should call updateTimeout action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      await deployment.updateTimeout(120);

      expect(actions.deploymentUpdateTimeout).toHaveBeenCalledWith(
        120,
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
    });

    test('when updateMarket method is invoked, it should call updateMarket action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

      await deployment.updateMarket('rdRYm53F9nj7VWenCvuJw4Zf85KEo5op9kAiQk52kFh');

      expect(actions.deploymentUpdateMarket).toHaveBeenCalledWith(
        'rdRYm53F9nj7VWenCvuJw4Zf85KEo5op9kAiQk52kFh',
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
    });

    test('when updateRequirements method is invoked, it should call updateRequirements action', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);
      const requirements = { name: 'NVIDIA GeForce RTX 4090', ram_gb: 64 };

      await deployment.updateRequirements(requirements, 'rdRYm53F9nj7VWenCvuJw4Zf85KEo5op9kAiQk52kFh');

      expect(actions.deploymentUpdateRequirements).toHaveBeenCalledWith(
        requirements,
        'rdRYm53F9nj7VWenCvuJw4Zf85KEo5op9kAiQk52kFh',
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
    });

    test('when updateRequirements is invoked without a market, it should pass null to post across markets', async () => {
      const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);
      const requirements = { name: ['NVIDIA GeForce RTX 4090', 'NVIDIA GeForce RTX 5090'] };

      await deployment.updateRequirements(requirements);

      expect(actions.deploymentUpdateRequirements).toHaveBeenCalledWith(
        requirements,
        null,
        global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
        expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
      );
    });

    describe('duplicate', () => {
      const copy = {
        ...global.TEST_MOCK_DEPLOYMENT,
        id: 'CopyDeploymentId111111111111111111111111111',
        name: 'copied-deployment',
      };

      beforeEach(() => {
        (actions.deploymentDuplicate as Mock).mockResolvedValue(copy);
      });

      test('when invoked, it should call duplicate action and wrap the copy', async () => {
        const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, true);

        const result = await deployment.duplicate({ name: 'copied-deployment', autostart: true });

        expect(actions.deploymentDuplicate).toHaveBeenCalledWith(
          { name: 'copied-deployment', autostart: true },
          global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
          expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
        );
        expect(result.id).toBe(copy.id);
        expect(result.name).toBe('copied-deployment');
        expect(result.created_at).toBeInstanceOf(Date);
        expect(result.start).toBeTypeOf('function');
        expect(result.duplicate).toBeTypeOf('function');
        expect(typeof result.vault).toBe('string');
        expect(deployment.id).toBe(global.TEST_MOCK_DEPLOYMENT.id);
      });

      test('when hasApiKey is false, the copy should include a vault', async () => {
        const deployment = createDeployment(global.TEST_MOCK_DEPLOYMENT, global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER, false);

        const result = await deployment.duplicate({ name: 'copied-deployment' });

        expect(result.vault).toBeDefined();
        expect(result.vault.address).toBe('vault-address');
      });
    });

    describe('volumes', () => {
      test('delegates list, add, update, and remove to deployment volume actions', async () => {
        const deployment = createDeployment(
          global.TEST_MOCK_DEPLOYMENT,
          global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER,
          true,
        );
        const attachBody = {
          name: 'checkpoints',
          volume: {
            type: 's3' as const,
            bucket: 'my-bucket',
            IAM: { REGION: 'us-east-1', ACCESS_KEY_ID: 'AKIA', SECRET_ACCESS_KEY: 'SECRET' },
          },
        };
        const updateBody = { ops: [{ id: 'trainer', readonly: true }] };

        const listed = await deployment.volumes.list();
        expect(listed).toHaveLength(1);
        expect(listed[0]?.name).toBe('checkpoints');
        expect(actions.deploymentGetVolumes).toHaveBeenCalledWith(
          global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
          expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
        );

        await deployment.volumes.add(attachBody);
        expect(actions.deploymentAddVolume).toHaveBeenCalledWith(
          attachBody,
          global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
          expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
        );

        await deployment.volumes.update('checkpoints', updateBody);
        expect(actions.deploymentUpdateVolume).toHaveBeenCalledWith(
          'checkpoints',
          updateBody,
          global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
          expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
        );

        await deployment.volumes.remove('checkpoints');
        expect(actions.deploymentRemoveVolume).toHaveBeenCalledWith(
          'checkpoints',
          global.TEST_DEPLOYMENT_ROUTE_CLIENTS_WITH_SIGNER.deploymentManager,
          expect.objectContaining({ id: global.TEST_MOCK_DEPLOYMENT.id }),
        );
      });
    });
  });
});
