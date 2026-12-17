import { describe, it, expect, beforeEach } from 'vitest';
import { findAssociatedTokenPda, TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import { FEE_WALLET } from '@nosana/jobs-program';

import { ClientFactory } from '../setup/index.js';

import {
  getStaticAccounts,
  type StaticAccountsCache,
} from '../../../src/utils/getStaticAccounts.js';
import type { ClientConfig } from '../../../src/config/types.js';

describe('getStaticAccounts', () => {
  let config: ClientConfig;

  beforeEach(() => {
    const client = ClientFactory.createMainnet();
    config = client.config;
  });

  it('returns static accounts with correct structure', async () => {
    const accounts = await getStaticAccounts(config.programs);

    expect(accounts.jobsProgram).toBe(config.programs.jobsAddress);
    expect(accounts.feeVault).toBeDefined();
  });

  it('derives the fee vault ATA from the jobs program fee wallet', async () => {
    const accounts = await getStaticAccounts(config.programs);
    const [expectedFeeVault] = await findAssociatedTokenPda({
      mint: config.programs.nosTokenAddress,
      owner: FEE_WALLET,
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
    });

    expect(accounts.feeVault).toBe(expectedFeeVault);
  });

  it('caches the result when cache object is provided', async () => {
    const cache: StaticAccountsCache = {};

    const first = await getStaticAccounts(config.programs, cache);
    const second = await getStaticAccounts(config.programs, cache);

    expect(first).toBe(second);
    expect(first.feeVault).toBe(second.feeVault);
  });

  it('shares initialization promise for concurrent calls', async () => {
    const cache: StaticAccountsCache = {};

    const [a, b, c] = await Promise.all([
      getStaticAccounts(config.programs, cache),
      getStaticAccounts(config.programs, cache),
      getStaticAccounts(config.programs, cache),
    ]);

    expect(a).toBe(b);
    expect(b).toBe(c);
    expect(a.feeVault).toBe(b.feeVault);
  });

  it('works without cache object', async () => {
    const accounts = await getStaticAccounts(config.programs);

    expect(accounts.jobsProgram).toBe(config.programs.jobsAddress);
    expect(accounts.feeVault).toBeDefined();
  });
});
