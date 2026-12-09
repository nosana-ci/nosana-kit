import { vi } from 'vitest';

import { createJobHeaderSigner, jobHeaderSignerFor, type JobHeaderRequests } from '../jobHeaderSigner.js';
import { createJobHeaderStore } from '../jobHeaderStore.js';

const T0 = 1_800_000_000_000;

/** A request that stays pending until the test settles it. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function fakeRequests(bulk: Record<string, string>): JobHeaderRequests & {
  signAll: ReturnType<typeof vi.fn>;
  signOne: ReturnType<typeof vi.fn>;
} {
  return {
    signAll: vi.fn(async () => bulk),
    signOne: vi.fn(async (job: string) => `${job}:one-sig:${T0}`),
  };
}

const newSigner = () => createJobHeaderSigner(createJobHeaderStore(() => T0));

describe('createJobHeaderSigner', () => {
  it('serves a stored header without signing', async () => {
    const signer = newSigner();
    const requests = fakeRequests({ 'job-a': `job-a:bulk-sig:${T0}` });
    await signer.signAll(requests);

    expect(await signer.header('job-a', requests)).toBe(`job-a:bulk-sig:${T0}`);
    expect(requests.signAll).toHaveBeenCalledTimes(1);
    expect(requests.signOne).not.toHaveBeenCalled();
  });

  it('bulk signs once for concurrent misses across jobs', async () => {
    const signer = newSigner();
    const requests = fakeRequests({ 'job-a': `job-a:bulk-sig:${T0}`, 'job-b': `job-b:bulk-sig:${T0}` });

    const headers = await Promise.all([
      signer.header('job-a', requests),
      signer.header('job-b', requests),
      signer.header('job-a', requests),
    ]);

    expect(headers).toEqual([`job-a:bulk-sig:${T0}`, `job-b:bulk-sig:${T0}`, `job-a:bulk-sig:${T0}`]);
    expect(requests.signAll).toHaveBeenCalledTimes(1);
    expect(requests.signOne).not.toHaveBeenCalled();
  });

  it('signs a job the bulk headers lack once, however many callers wait', async () => {
    const signer = newSigner();
    const requests = fakeRequests({});

    const headers = await Promise.all([signer.header('job-new', requests), signer.header('job-new', requests)]);

    expect(headers).toEqual([`job-new:one-sig:${T0}`, `job-new:one-sig:${T0}`]);
    expect(requests.signOne).toHaveBeenCalledTimes(1);
    expect(await signer.header('job-new', requests)).toBe(`job-new:one-sig:${T0}`);
    expect(requests.signOne).toHaveBeenCalledTimes(1);
  });

  it('signs the job on its own when the bulk signing fails', async () => {
    const signer = newSigner();
    const requests = fakeRequests({});
    requests.signAll.mockRejectedValueOnce(new Error('bulk unavailable'));

    expect(await signer.header('job-a', requests)).toBe(`job-a:one-sig:${T0}`);
    expect(requests.signOne).toHaveBeenCalledWith('job-a');
  });

  it('reports a failed single signing and retries on the next call', async () => {
    const signer = newSigner();
    const requests = fakeRequests({});
    requests.signOne.mockRejectedValueOnce(new Error('signing failed'));

    await expect(signer.header('job-a', requests)).rejects.toThrow('signing failed');
    expect(await signer.header('job-a', requests)).toBe(`job-a:one-sig:${T0}`);
    expect(requests.signOne).toHaveBeenCalledTimes(2);
  });

  it('shares an in-flight bulk signing and signs afresh once it settles', async () => {
    const signer = newSigner();
    const pending = deferred<Record<string, string>>();
    const requests = fakeRequests({});
    requests.signAll.mockImplementationOnce(() => pending.promise);

    const first = signer.signAll(requests);
    const second = signer.signAll(requests);
    pending.resolve({ 'job-a': `job-a:bulk-sig:${T0}` });

    expect(await first).toBe(await second);
    expect(requests.signAll).toHaveBeenCalledTimes(1);
    await signer.signAll(requests);
    expect(requests.signAll).toHaveBeenCalledTimes(2);
  });

  it('lets every waiting caller see a failed bulk signing, then signs afresh', async () => {
    const signer = newSigner();
    const pending = deferred<Record<string, string>>();
    const requests = fakeRequests({});
    requests.signAll.mockImplementationOnce(() => pending.promise);

    const waiting = [signer.signAll(requests), signer.signAll(requests)];
    pending.reject(new Error('bulk unavailable'));

    for (const call of waiting) await expect(call).rejects.toThrow('bulk unavailable');
    await signer.signAll(requests);
    expect(requests.signAll).toHaveBeenCalledTimes(2);
  });
});

describe('jobHeaderSignerFor', () => {
  it('shares a signer per client and deployment across deployment objects', () => {
    const client = {};
    const signer = jobHeaderSignerFor(client, 'dep-1');

    expect(jobHeaderSignerFor(client, 'dep-1')).toBe(signer);
    expect(jobHeaderSignerFor(client, 'dep-2')).not.toBe(signer);
    expect(jobHeaderSignerFor({}, 'dep-1')).not.toBe(signer);
  });
});
