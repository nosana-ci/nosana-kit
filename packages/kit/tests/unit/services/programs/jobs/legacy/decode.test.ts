import { describe, it, expect } from 'vitest';
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import * as programClient from '@nosana/jobs-program';

import { parseLegacyJobsInstruction } from '../../../../../../src/services/programs/jobs/legacy/decode.js';
import { legacyList } from '../../../../../../src/services/programs/jobs/legacy/list.js';
import { legacyExtend } from '../../../../../../src/services/programs/jobs/legacy/extend.js';
import { AddressFactory } from '../../../../setup/index.js';
import { IPFS_HASH, MARKET, REWARDS, WALLET, helperParams } from './fixtures.js';

const signer = (seed: number) => ({ address: AddressFactory.create(seed) }) as never;

/** A current `extend`, which has as many accounts as a legacy one. */
function currentExtend() {
  return programClient.getExtendInstruction({
    job: AddressFactory.create(180),
    market: MARKET,
    user: AddressFactory.create(181),
    vault: AddressFactory.create(182),
    authority: signer(183),
    payer: signer(184),
    run: AddressFactory.create(185),
    nodeUser: AddressFactory.create(186),
    feeVault: AddressFactory.create(187),
    timeout: 60,
  });
}

describe('parseLegacyJobsInstruction', () => {
  it('labels a legacy list with the legacy program names', async () => {
    const instruction = await legacyList(
      { market: MARKET, timeout: 60, ipfsHash: IPFS_HASH },
      helperParams()
    );

    const parsed = parseLegacyJobsInstruction('list', instruction);
    expect(parsed?.accounts.rewardsReflection?.address).toBe(REWARDS.rewardsReflection);
    expect(parsed?.accounts.authority?.address).toBe(WALLET.address);
  });

  it('labels a legacy extend', async () => {
    const [instruction] = await legacyExtend(
      { job: AddressFactory.create(180), timeout: 30 },
      helperParams()
    );

    const parsed = parseLegacyJobsInstruction('extend', instruction);
    expect(parsed?.accounts.tokenProgram?.address).toBe(TOKEN_PROGRAM_ADDRESS);
    expect(parsed?.accounts.rewardsVault?.address).toBe(REWARDS.rewardsVault);
  });

  it('leaves a current extend, which has as many accounts, to the current decoder', () => {
    expect(parseLegacyJobsInstruction('extend', currentExtend())).toBeUndefined();
  });

  it('leaves a current list, which has fewer accounts, to the current decoder', async () => {
    const current = programClient.getListInstruction({
      job: signer(190),
      run: signer(191),
      market: MARKET,
      user: AddressFactory.create(192),
      vault: AddressFactory.create(193),
      payer: signer(194),
      authority: signer(195),
      ipfsJob: new Uint8Array(32),
      timeout: 60,
    });
    expect(parseLegacyJobsInstruction('list', current)).toBeUndefined();
  });

  it('leaves the instructions that did not change to the current decoder', () => {
    expect(parseLegacyJobsInstruction('end', currentExtend())).toBeUndefined();
  });
});
