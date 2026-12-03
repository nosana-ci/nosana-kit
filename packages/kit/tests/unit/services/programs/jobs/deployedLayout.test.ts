import { describe, it, expect, vi } from 'vitest';
import { type Address, type Instruction, AccountRole, getAddressEncoder } from '@solana/kit';
import { LIST_INSTRUCTION_ACCOUNTS } from '@nosana/jobs-program';

import {
  type JobsProgramRelease,
  createMatchDeployedLayout,
} from '../../../../../src/services/programs/jobs/deployedLayout.js';
import { AddressFactory } from '../../../setup/index.js';

const UPGRADED_ACCOUNT_COUNT = Object.keys(LIST_INSTRUCTION_ACCOUNTS).length;
const LEGACY_ACCOUNT_COUNT = UPGRADED_ACCOUNT_COUNT + 3;

// What a program answers to a layout it does not take, and to a failure of its own.
const WRONG_LAYOUT = { InstructionError: [0, { Custom: 3010n }] };
const NO_FUNDS_FOR_FEE = 'InsufficientFundsForFee';

const FEE_PAYER = AddressFactory.create(900);
const REWARDS_REFLECTION = AddressFactory.create(901);
const rewards = async () => ({
  rewardsReflection: REWARDS_REFLECTION,
  rewardsVault: AddressFactory.create(902),
  rewardsProgram: AddressFactory.create(903),
});

function upgradedList(): Instruction {
  const accounts = Object.keys(LIST_INSTRUCTION_ACCOUNTS).map((_, i) => ({
    address: AddressFactory.create(600 + i),
    role: AccountRole.WRITABLE,
  }));
  return { programAddress: AddressFactory.create(1), accounts, data: new Uint8Array([7]) };
}

/** Whether a simulated wire transaction names `account`. */
function names(wire: string, account: Address): boolean {
  return Buffer.from(wire, 'base64').includes(Buffer.from(getAddressEncoder().encode(account)));
}

/**
 * An RPC whose program accepts only the layout of the `deployed` release, which a test may
 * change to upgrade or roll back the program. `failure` fails every simulation for a reason of
 * its own, an `Error` is thrown by the RPC call itself.
 */
function deployedProgram(initial: JobsProgramRelease) {
  const program = { deployed: initial, failure: undefined as unknown };
  const simulateTransaction = vi.fn((wire: string) => ({
    send: async () => {
      if (program.failure instanceof Error) throw program.failure;
      if (program.failure) return { value: { err: program.failure } };
      const release = names(wire, REWARDS_REFLECTION) ? 'legacy' : 'upgraded';
      return { value: { err: release === program.deployed ? null : WRONG_LAYOUT } };
    },
  }));
  const solana = { rpc: { simulateTransaction } } as never;
  const logger = { info: vi.fn() };
  return {
    program,
    simulateTransaction,
    logger,
    match: createMatchDeployedLayout(solana, rewards, logger),
  };
}

describe('createMatchDeployedLayout', () => {
  it('builds the legacy layout while the legacy program runs, simulating each build once', async () => {
    const { match, simulateTransaction } = deployedProgram('legacy');

    expect((await match('list', upgradedList(), FEE_PAYER)).accounts).toHaveLength(
      LEGACY_ACCOUNT_COUNT
    );
    await match('list', upgradedList(), FEE_PAYER);
    expect(simulateTransaction).toHaveBeenCalledTimes(2);
  });

  it('switches to the upgraded layout once the program only accepts that one', async () => {
    const { match, simulateTransaction, logger } = deployedProgram('upgraded');

    const upgraded = upgradedList();
    expect(await match('list', upgraded, FEE_PAYER)).toBe(upgraded);
    expect(simulateTransaction).toHaveBeenCalledTimes(2);
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('upgraded'));

    await match('list', upgradedList(), FEE_PAYER);
    expect(simulateTransaction).toHaveBeenCalledTimes(3);
  });

  it('switches back to the legacy layout when the program is rolled back', async () => {
    const { match, program } = deployedProgram('upgraded');
    await match('list', upgradedList(), FEE_PAYER);

    program.deployed = 'legacy';
    expect((await match('list', upgradedList(), FEE_PAYER)).accounts).toHaveLength(
      LEGACY_ACCOUNT_COUNT
    );

    program.deployed = 'upgraded';
    const upgraded = upgradedList();
    expect(await match('list', upgraded, FEE_PAYER)).toBe(upgraded);
  });

  it('keeps the release when the program rejects both layouts for a reason of its own', async () => {
    const { match, program, simulateTransaction } = deployedProgram('upgraded');
    await match('list', upgradedList(), FEE_PAYER);

    program.failure = NO_FUNDS_FOR_FEE;
    const upgraded = upgradedList();
    expect(await match('list', upgraded, FEE_PAYER)).toBe(upgraded);

    program.failure = undefined;
    simulateTransaction.mockClear();
    await match('list', upgradedList(), FEE_PAYER);
    expect(simulateTransaction).toHaveBeenCalledTimes(1);
  });

  it('passes on an error of the RPC itself', async () => {
    const { match, program } = deployedProgram('legacy');
    program.failure = new Error('connection refused');

    await expect(match('list', upgradedList(), FEE_PAYER)).rejects.toThrow('connection refused');
  });

  it('lets the given payer pay for the simulation', async () => {
    const { match, simulateTransaction } = deployedProgram('legacy');
    await match('list', upgradedList(), FEE_PAYER);
    expect(names(simulateTransaction.mock.calls[0][0], FEE_PAYER)).toBe(true);
  });

  it("lets the client's own fee payer pay for the simulation", async () => {
    const { simulateTransaction } = deployedProgram('legacy');
    const clientFeePayer = AddressFactory.create(904);
    const solana = { rpc: { simulateTransaction }, feePayer: { address: clientFeePayer } } as never;

    await createMatchDeployedLayout(solana, rewards, { info: vi.fn() })(
      'list',
      upgradedList(),
      FEE_PAYER
    );
    expect(names(simulateTransaction.mock.calls[0][0], clientFeePayer)).toBe(true);
    expect(names(simulateTransaction.mock.calls[0][0], FEE_PAYER)).toBe(false);
  });

  it('simulates a build after the setup that runs before it in its transaction', async () => {
    const { match, simulateTransaction } = deployedProgram('legacy');
    const setupProgram = AddressFactory.create(905);

    await match('list', upgradedList(), FEE_PAYER, [
      { programAddress: setupProgram, data: new Uint8Array([1]) },
    ]);
    expect(names(simulateTransaction.mock.calls[0][0], setupProgram)).toBe(true);
  });

  it('simulates without signatures against a recent blockhash', async () => {
    const { match, simulateTransaction } = deployedProgram('legacy');

    await match('list', upgradedList(), FEE_PAYER);
    expect(simulateTransaction).toHaveBeenCalledWith(expect.any(String), {
      encoding: 'base64',
      sigVerify: false,
      replaceRecentBlockhash: true,
    });
  });
});
