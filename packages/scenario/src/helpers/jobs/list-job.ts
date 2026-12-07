import type { Address, ListParams, NosanaClient } from '@nosana/kit';
import { decodeJobsInstruction } from '@nosana/kit';
import { expect } from 'vitest';
import { resolveClient } from '../resolve-client.js';

const DEFAULT_TIMEOUT = 3600;
const DEFAULT_IPFS_HASH = 'QmVp8m3Uq1Cm6JJ3NsuTMSGLNnqXa1mC85uV7YxBREQ78p';

export async function listJob(
  params: Omit<ListParams, 'timeout' | 'ipfsHash'> &
    Partial<Pick<ListParams, 'timeout' | 'ipfsHash'>>,
  clientOverride?: NosanaClient
): Promise<Address> {
  const client = await resolveClient(clientOverride);
  const instruction = await client.jobs.list({
    timeout: DEFAULT_TIMEOUT,
    ipfsHash: DEFAULT_IPFS_HASH,
    ...params,
  });
  const tx = await client.solana.buildSignAndSend(instruction);

  // decoded in the layout of the release it was built for
  const jobAddress = decodeJobsInstruction(instruction)?.accounts.job;
  if (!jobAddress) throw new Error('The list instruction names no job');
  expect(tx).not.toBeNull();

  return jobAddress;
}
