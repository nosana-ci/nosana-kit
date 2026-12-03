import { describe, it, expect } from 'vitest';
import { type Instruction, AccountRole, address } from '@solana/kit';
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import bs58 from 'bs58';
import {
  getDelistInstructionDataEncoder,
  getExtendInstructionDataEncoder,
  getListInstructionDataEncoder,
} from '@nosana/jobs-program';

import { decodeJobsInstruction } from '../../../../../src/services/programs/jobs/decode.js';

// A valid 32-byte address derived from a seed (high byte set so it encodes full length).
function addr(seed: number) {
  const buf = new Uint8Array(32);
  buf[0] = 100 + seed;
  buf[31] = seed;
  return address(bs58.encode(buf));
}

const JOBS_PROGRAM = addr(0);

// A list's accounts in the legacy layout; the upgraded layout drops the three rewards accounts.
const LIST_ACCOUNT_ORDER = [
  'job',
  'market',
  'run',
  'user',
  'vault',
  'payer',
  'rewardsReflection',
  'rewardsVault',
  'authority',
  'rewardsProgram',
  'tokenProgram',
  'systemProgram',
  'marketSettings',
  'projectNft',
  'projectMetadata',
] as const;

const REWARDS_ACCOUNTS: readonly string[] = ['rewardsReflection', 'rewardsVault', 'rewardsProgram'];

// Where the token program sits tells the layouts apart, so it keeps its real address.
const addressOf = (name: string, i: number) =>
  name === 'tokenProgram' ? TOKEN_PROGRAM_ADDRESS : addr(i + 1);

function makeListInstruction(layout: 'legacy' | 'upgraded' = 'legacy'): Instruction {
  const accounts = LIST_ACCOUNT_ORDER.map((name, i) => ({
    address: addressOf(name, i),
    role: AccountRole.READONLY,
  })).filter((_, i) => layout === 'legacy' || !REWARDS_ACCOUNTS.includes(LIST_ACCOUNT_ORDER[i]));
  const data = getListInstructionDataEncoder().encode({
    ipfsJob: new Uint8Array(32),
    timeout: 0,
  });
  return { programAddress: JOBS_PROGRAM, accounts, data };
}

// The account order parseDelistInstruction reads them in (job is first).
const DELIST_ACCOUNT_ORDER = [
  'job',
  'market',
  'deposit',
  'payer',
  'vault',
  'tokenProgram',
  'authority',
] as const;

function makeDelistInstruction(): Instruction {
  const accounts = DELIST_ACCOUNT_ORDER.map((_, i) => ({
    address: addr(i + 1),
    role: AccountRole.READONLY,
  }));
  return {
    programAddress: JOBS_PROGRAM,
    accounts,
    data: getDelistInstructionDataEncoder().encode({}),
  };
}

describe('decodeJobsInstruction', () => {
  it('decodes a list instruction and labels its accounts', () => {
    const decoded = decodeJobsInstruction(makeListInstruction());

    expect(decoded?.name).toBe('list');
    // The created job/run addresses are recovered from the instruction's metas.
    expect(decoded?.accounts.job).toBe(addr(1));
    expect(decoded?.accounts.market).toBe(addr(2));
    expect(decoded?.accounts.run).toBe(addr(3));
    expect(decoded?.accounts.authority).toBe(addr(9));
    // a legacy list keeps the legacy program's names for the accounts only it takes
    expect(decoded?.accounts.rewardsReflection).toBe(addr(7));
  });

  it('labels the accounts of an upgraded layout list the same way', () => {
    const decoded = decodeJobsInstruction(makeListInstruction('upgraded'));

    expect(decoded?.accounts.job).toBe(addr(1));
    expect(decoded?.accounts.authority).toBe(addr(9));
    expect(decoded?.accounts.tokenProgram).toBe(TOKEN_PROGRAM_ADDRESS);
  });

  it('labels a legacy extend, which has as many accounts as an upgraded one', () => {
    const legacyOrder = [
      'job',
      'market',
      'user',
      'vault',
      'rewardsReflection',
      'rewardsVault',
      'authority',
      'payer',
      'rewardsProgram',
      'tokenProgram',
    ];
    const decoded = decodeJobsInstruction({
      programAddress: JOBS_PROGRAM,
      accounts: legacyOrder.map((name, i) => ({
        address: addressOf(name, i),
        role: AccountRole.READONLY,
      })),
      data: getExtendInstructionDataEncoder().encode({ timeout: 60 }),
    });

    expect(decoded?.name).toBe('extend');
    expect(decoded?.accounts.authority).toBe(addr(7));
    expect(decoded?.accounts.payer).toBe(addr(8));
    expect(decoded?.accounts.tokenProgram).toBe(TOKEN_PROGRAM_ADDRESS);
    // the accounts of a period are not in the legacy layout
    expect(decoded?.accounts.run).toBeUndefined();
    expect(decoded?.accounts.feeVault).toBeUndefined();
  });

  it('decodes the instruction arguments', () => {
    const decoded = decodeJobsInstruction(makeListInstruction());
    expect(decoded?.data.timeout).toBe(0n);
  });

  it('decodes a non-list instruction (delist) with the same shape', () => {
    const decoded = decodeJobsInstruction(makeDelistInstruction());

    expect(decoded?.name).toBe('delist');
    // `job` is labelled identically to a list, so exploration is uniform across ops.
    expect(decoded?.accounts.job).toBe(addr(1));
    expect(decoded?.accounts.market).toBe(addr(2));
  });

  it('returns undefined for an unknown (non-jobs) instruction', () => {
    const ix: Instruction = {
      programAddress: JOBS_PROGRAM,
      accounts: [{ address: JOBS_PROGRAM, role: AccountRole.READONLY }],
      data: new Uint8Array([9, 9, 9, 9, 9, 9, 9, 9, 0, 0]),
    };
    expect(decodeJobsInstruction(ix)).toBeUndefined();
  });

  it('returns undefined when the instruction data is shorter than a discriminator', () => {
    const ix: Instruction = {
      programAddress: JOBS_PROGRAM,
      accounts: [],
      data: new Uint8Array([1, 2, 3]),
    };
    expect(decodeJobsInstruction(ix)).toBeUndefined();
  });

  it('returns undefined (does not throw) when accounts are missing', () => {
    // A correctly-identified list instruction whose accounts were stripped: the
    // parser throws "Not enough accounts" and we swallow it to undefined.
    const data = getListInstructionDataEncoder().encode({
      ipfsJob: new Uint8Array(32),
      timeout: 0,
    });
    const ix: Instruction = { programAddress: JOBS_PROGRAM, accounts: [], data };
    expect(decodeJobsInstruction(ix)).toBeUndefined();
  });
});

describe('decodeJobsInstruction optional accounts', () => {
  it('leaves out optional accounts that were encoded as the program id', () => {
    const instruction = makeListInstruction();
    const accounts = instruction.accounts!.map((account, i) =>
      i >= LIST_ACCOUNT_ORDER.indexOf('projectNft')
        ? { ...account, address: JOBS_PROGRAM }
        : account
    );
    const decoded = decodeJobsInstruction({ ...instruction, accounts });

    expect(decoded?.name).toBe('list');
    expect(decoded?.accounts.marketSettings).toBe(
      addr(LIST_ACCOUNT_ORDER.indexOf('marketSettings') + 1)
    );
    expect(decoded?.accounts.projectNft).toBeUndefined();
    expect(decoded?.accounts.projectMetadata).toBeUndefined();
  });
});
