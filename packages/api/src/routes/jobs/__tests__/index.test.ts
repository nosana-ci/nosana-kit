import { Mock } from 'vitest';
import { createNosanaJobsApi } from '../index.js';

const TEST_MARKET = 'test-market';
const TEST_BATCH_ADDRESS = 'addr1';

describe('createNosanaJobsApi', () => {
  describe('get', () => {
    it('should return the job', async () => {
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: global.TEST_MOCK_JOB,
        error: null,
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const result = await api.get(
        '4XGB9rCfsM4QjMaGDCekF42izsJzYzGftg2xxMReWkyn',
      );

      expect(result).toEqual(global.TEST_MOCK_JOB);
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: null,
        error: { message: 'Not found' },
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.get('invalid')).rejects.toThrow('Failed to get job');
    });
  });

  describe('getAll', () => {
    it('should return a page of jobs', async () => {
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: { jobs: [global.TEST_MOCK_JOB], totalJobs: 1, nextCursor: null },
        error: null,
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const result = await api.getAll();

      expect(result).toMatchObject({ jobs: [global.TEST_MOCK_JOB], total_items: 1 });
      expect(result.nextPage).toBeNull();
      expect(result.previousPage).toBeNull();
    });

    it('should page forward with the cursor and back through the cursors it used', async () => {
      const get = global.TEST_MOCK_CLIENT.GET as Mock;
      get.mockImplementation(async (_path, { params }) => ({
        data: {
          jobs: [],
          totalJobs: 3,
          nextCursor: { undefined: 'c1', c1: 'c2', c2: null }[String(params.query.cursor)],
        },
        error: null,
      }));
      const cursorOfLastCall = () => get.mock.lastCall![1].params.query.cursor;

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const first = await api.getAll({ limit: 1 });
      const second = await first.nextPage!();
      expect(cursorOfLastCall()).toBe('c1');
      const third = await second.nextPage!();
      expect(cursorOfLastCall()).toBe('c2');
      expect(third.nextPage).toBeNull();

      const backToSecond = await third.previousPage!();
      expect(cursorOfLastCall()).toBe('c1');
      const backToFirst = await backToSecond.previousPage!();
      expect(cursorOfLastCall()).toBeUndefined();
      expect(backToFirst.previousPage).toBeNull();
      expect(get.mock.lastCall![1].params.query.limit).toBe(1);
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: null,
        error: { message: 'Server error' },
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.getAll()).rejects.toThrow('Failed to get all jobs');
    });
  });

  describe('list', () => {
    it('should return the list job response', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({
        data: global.TEST_MOCK_CREATE_JOB_RESPONSE,
        error: null,
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const result = await api.list(global.TEST_CREATE_JOB_REQUEST);

      expect(result).toEqual(global.TEST_MOCK_CREATE_JOB_RESPONSE);
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({
        data: null,
        error: { message: 'Insufficient credits' },
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.list(global.TEST_CREATE_JOB_REQUEST)).rejects.toThrow(
        'Failed to list job',
      );
    });

    it('should not attach an Idempotency-Key header when no key is provided', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({ data: global.TEST_MOCK_CREATE_JOB_RESPONSE, error: null });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      await api.list(global.TEST_CREATE_JOB_REQUEST);

      const [, options] = (global.TEST_MOCK_CLIENT.POST as Mock).mock.calls[0];
      expect(options.headers).toBeUndefined();
    });

    it('should attach the Idempotency-Key header when a key is provided', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({ data: global.TEST_MOCK_CREATE_JOB_RESPONSE, error: null });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      await api.list(global.TEST_CREATE_JOB_REQUEST, { idempotencyKey: 'idem-list-1' });

      const [path, options] = (global.TEST_MOCK_CLIENT.POST as Mock).mock.calls[0];
      expect(path).toEqual('/jobs/list');
      expect(options.headers).toEqual({ 'Idempotency-Key': 'idem-list-1' });
    });

    test('it surfaces the HTTP status and Retry-After on a coded 409 control response', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({
        data: null,
        error: { code: 'IDEMPOTENCY_KEY_IN_PROGRESS', message: 'In progress' },
        response: new Response(null, { status: 409, headers: { 'Retry-After': '5' } }),
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.list(global.TEST_CREATE_JOB_REQUEST)).rejects.toMatchObject({
        code: 'IDEMPOTENCY_KEY_IN_PROGRESS',
        statusCode: 409,
        retryAfter: 5,
      });
    });
  });

  describe('extend', () => {
    it('should return the extended job response', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({
        data: global.TEST_MOCK_EXTEND_JOB_RESPONSE,
        error: null,
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const result = await api.extend({
        address: '8TjrkaZmW2UFjpm2Va5LECJc7zoFrbUJETk6fPimGi9a',
        seconds: 3600,
      });

      expect(result).toEqual(global.TEST_MOCK_EXTEND_JOB_RESPONSE);
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({
        data: null,
        error: { message: 'Job not found' },
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.extend({ address: 'invalid', seconds: 3600 })).rejects.toThrow(
        'Failed to extend job',
      );
    });

    it('should attach the Idempotency-Key header when a key is provided', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({ data: global.TEST_MOCK_EXTEND_JOB_RESPONSE, error: null });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      await api.extend(global.TEST_EXTEND_JOB_REQUEST, { idempotencyKey: 'idem-extend-1' });

      const [path, options] = (global.TEST_MOCK_CLIENT.POST as Mock).mock.calls[0];
      expect(path).toEqual('/jobs/{address}/extend');
      expect(options.headers).toEqual({ 'Idempotency-Key': 'idem-extend-1' });
    });
  });

  describe('stop', () => {
    it('should return the stop job response', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({
        data: global.TEST_MOCK_STOP_JOB_RESPONSE,
        error: null,
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const result = await api.stop(
        'A22xnkSkpBd4a7ExfwZnfFpUbMc1zRBT6NyzVHzf1S6Q',
      );

      expect(result).toEqual(global.TEST_MOCK_STOP_JOB_RESPONSE);
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({
        data: null,
        error: { message: 'Cannot stop' },
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.stop('invalid')).rejects.toThrow('Failed to stop job');
    });

    it('should attach the Idempotency-Key header when a key is provided', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({ data: global.TEST_MOCK_STOP_JOB_RESPONSE, error: null });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      await api.stop('A22xnkSkpBd4a7ExfwZnfFpUbMc1zRBT6NyzVHzf1S6Q', { idempotencyKey: 'idem-stop-1' });

      const [path, options] = (global.TEST_MOCK_CLIENT.POST as Mock).mock.calls[0];
      expect(path).toEqual('/jobs/{address}/stop');
      expect(options.headers).toEqual({ 'Idempotency-Key': 'idem-stop-1' });
    });
  });

  describe('batch', () => {
    const BATCH_RESPONSE = {
      items: [
        { index: 0, status: 'confirmed', job: 'JobAddr1', run: 'RunAddr1' },
        { index: 1, status: 'expired' },
      ],
    };

    it('listBatch posts to the batch endpoint with the required Idempotency-Key and returns items', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({ data: BATCH_RESPONSE, error: null });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const request = { jobs: [{ ipfsHash: 'Qm...', market: 'MarketAddr' }] };
      const result = await api.listBatch(request, { idempotencyKey: 'batch-list-1' });

      const [path, options] = (global.TEST_MOCK_CLIENT.POST as Mock).mock.calls[0];
      expect(path).toEqual('/jobs/list/batch');
      expect(options.body).toEqual(request);
      expect(options.params.header).toEqual({ 'Idempotency-Key': 'batch-list-1' });
      expect(result).toEqual(BATCH_RESPONSE);
    });

    it('assignBatch posts to the assign batch endpoint with the required Idempotency-Key and returns items', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({ data: BATCH_RESPONSE, error: null });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const request = { jobs: [{ ipfsHash: 'Qm...', market: 'MarketAddr', timeout: 3600, node: 'NodeAddr' }] };
      const result = await api.assignBatch(request, { idempotencyKey: 'batch-assign-1' });

      const [path, options] = (global.TEST_MOCK_CLIENT.POST as Mock).mock.calls[0];
      expect(path).toEqual('/jobs/assign/batch');
      expect(options.body).toEqual(request);
      expect(options.params.header).toEqual({ 'Idempotency-Key': 'batch-assign-1' });
      expect(result).toEqual(BATCH_RESPONSE);
    });

    it('extendBatch posts to the batch endpoint with the key', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({ data: BATCH_RESPONSE, error: null });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      await api.extendBatch({ jobs: [{ jobAddress: 'JobAddr1', seconds: 600 }] }, { idempotencyKey: 'batch-extend-1' });

      const [path, options] = (global.TEST_MOCK_CLIENT.POST as Mock).mock.calls[0];
      expect(path).toEqual('/jobs/extend/batch');
      expect(options.params.header).toEqual({ 'Idempotency-Key': 'batch-extend-1' });
    });

    it('stopBatch posts to the batch endpoint with the key', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({ data: BATCH_RESPONSE, error: null });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      await api.stopBatch({ jobs: [{ jobAddress: 'JobAddr1' }] }, { idempotencyKey: 'batch-stop-1' });

      const [path, options] = (global.TEST_MOCK_CLIENT.POST as Mock).mock.calls[0];
      expect(path).toEqual('/jobs/stop/batch');
      expect(options.params.header).toEqual({ 'Idempotency-Key': 'batch-stop-1' });
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({ data: null, error: { message: 'Idempotency-Key required' } });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(
        api.listBatch({ jobs: [] }, { idempotencyKey: 'batch-list-err' }),
      ).rejects.toThrow('Failed to list job batch');
    });

    test('assignBatch throws a formatted error when an error is returned', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({ data: null, error: { message: 'Idempotency-Key required' } });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(
        api.assignBatch({ jobs: [] }, { idempotencyKey: 'batch-assign-err' }),
      ).rejects.toThrow('Failed to assign job batch');
    });
  });

  describe('getRunning', () => {
    it('should return running jobs', async () => {
      const mockResponse = { jobs: ['job1'] };
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: mockResponse,
        error: null,
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const result = await api.getRunning();

      expect(result).toEqual(mockResponse);
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: null,
        error: { message: 'Error' },
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.getRunning()).rejects.toThrow('Failed to get running jobs');
    });
  });

  describe('getRunningNodes', () => {
    it('should return running nodes', async () => {
      const mockResponse = { nodes: ['node1'] };
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: mockResponse,
        error: null,
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const result = await api.getRunningNodes({ market: TEST_MARKET });

      expect(result).toEqual(mockResponse);
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: null,
        error: { message: 'Error' },
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.getRunningNodes({ market: TEST_MARKET })).rejects.toThrow('Failed to get running nodes');
    });
  });

  describe('getLongRunning', () => {
    it('should return long-running jobs', async () => {
      const mockResponse = { jobs: ['job1'] };
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: mockResponse,
        error: null,
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const result = await api.getLongRunning();

      expect(result).toEqual(mockResponse);
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: null,
        error: { message: 'Error' },
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.getLongRunning()).rejects.toThrow('Failed to get long-running jobs');
    });
  });

  describe('getStats', () => {
    it('should return job stats', async () => {
      const mockResponse = { total: 100 };
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: mockResponse,
        error: null,
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const result = await api.getStats();

      expect(result).toEqual(mockResponse);
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: null,
        error: { message: 'Error' },
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.getStats()).rejects.toThrow('Failed to get job stats');
    });
  });

  describe('getStatsTimestamps', () => {
    it('should return job stats timestamps', async () => {
      const mockResponse = { timestamps: [1000, 2000] };
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: mockResponse,
        error: null,
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const result = await api.getStatsTimestamps();

      expect(result).toEqual(mockResponse);
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: null,
        error: { message: 'Error' },
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.getStatsTimestamps()).rejects.toThrow('Failed to get job stats timestamps');
    });
  });

  describe('getCount', () => {
    it('should return job count', async () => {
      const mockResponse = { count: 42 };
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: mockResponse,
        error: null,
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const result = await api.getCount();

      expect(result).toEqual(mockResponse);
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({
        data: null,
        error: { message: 'Error' },
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.getCount()).rejects.toThrow('Failed to get job count');
    });
  });

  describe('getBatch', () => {
    it('should return batch of jobs', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({
        data: [global.TEST_MOCK_JOB],
        error: null,
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });
      const result = await api.getBatch({ addresses: [TEST_BATCH_ADDRESS] });

      expect(result).toEqual([global.TEST_MOCK_JOB]);
    });

    test('when an error is returned, it should throw a formatted error', async () => {
      (global.TEST_MOCK_CLIENT.POST as Mock).mockResolvedValue({
        data: null,
        error: { message: 'Error' },
      });

      const api = createNosanaJobsApi({
        blockchainIndexer: global.TEST_MOCK_CLIENT,
        clientManager: global.TEST_MOCK_CLIENT,
      });

      await expect(api.getBatch({ addresses: [] })).rejects.toThrow('Failed to get jobs batch');
    });
  });
});

describe('createNosanaJobsApi with node access', () => {
  it('get merges the job current state with the node job API of the node the indexer reports', async () => {
    (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({ data: global.TEST_MOCK_JOB, error: null });
    const nodeJob = { address: 'job', node: global.TEST_MOCK_JOB.node, ssh: { add: vi.fn() } };
    const node = vi.fn(() => ({ job: vi.fn(() => nodeJob) }));

    const api = createNosanaJobsApi({
      blockchainIndexer: global.TEST_MOCK_CLIENT,
      clientManager: global.TEST_MOCK_CLIENT,
      node: node as never,
    });

    const result = await api.get('job');
    expect(node).toHaveBeenCalledWith(global.TEST_MOCK_JOB.node);
    // The current state and the node job API (ssh, …) are flat-merged onto one object.
    expect(result).toEqual({ ...global.TEST_MOCK_JOB, ...nodeJob });
  });

  it('get still answers a job no node has picked up, whose node methods explain that', async () => {
    const queued = { ...global.TEST_MOCK_JOB, node: '' };
    (global.TEST_MOCK_CLIENT.GET as Mock).mockResolvedValue({ data: queued, error: null });
    const node = vi.fn();
    const api = createNosanaJobsApi({
      blockchainIndexer: global.TEST_MOCK_CLIENT,
      clientManager: global.TEST_MOCK_CLIENT,
      node: node as never,
    });

    const job = await api.get('job');
    expect(job).toMatchObject(queued);
    expect(node).not.toHaveBeenCalled();
    await expect(job.ssh.add('ssh-ed25519 AAAA')).rejects.toThrow('Job job has no assigned node.');
    await expect(job.setDefinition({ version: '0.1', type: 'container', ops: [] } as never)).rejects.toThrow(
      'Job job has no assigned node.',
    );
    expect(() => job.ssh.command()).toThrow('Job job has no assigned node.');
  });
});
