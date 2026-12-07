import { describe, it, expect, vi } from 'vitest';
import { type Address, type Instruction, AccountRole, getAddressEncoder } from '@solana/kit';

import {
  type JobsProgramRelease,
  createBuildForDeployedRelease,
} from '../../../../../../src/services/programs/jobs/legacy/deployedRelease.js';
import { AddressFactory } from '../../../../setup/index.js';

// What a program answers to a build for the other release, and to a failure of its own.
const WRONG_RELEASE = { InstructionError: [0, { Custom: 3010n }] };
const NO_FUNDS_FOR_FEE = 'InsufficientFundsForFee';

const SIMULATION_PAYER = AddressFactory.create(900);
// Each release's build names its own account, which is how the fake program tells them apart.
const MARK: Record<JobsProgramRelease, Address> = {
  legacy: AddressFactory.create(901),
  current: AddressFactory.create(902),
};

function buildFor(release: JobsProgramRelease): Instruction {
  return {
    programAddress: AddressFactory.create(1),
    accounts: [{ address: MARK[release], role: AccountRole.WRITABLE }],
    data: new Uint8Array([7]),
  };
}

/** Builds for both releases, counting how often each is made. */
function releaseBuilds() {
  return {
    current: vi.fn(async () => buildFor('current')),
    legacy: vi.fn(async () => buildFor('legacy')),
  };
}

/** Whether a simulated wire transaction names `account`. */
function names(wire: string, account: Address): boolean {
  return Buffer.from(wire, 'base64').includes(Buffer.from(getAddressEncoder().encode(account)));
}

/**
 * An RPC whose program accepts only the builds of the `deployed` release, which a test may
 * change to upgrade or roll back the program. `failure` fails every simulation for a reason of
 * its own; an `Error` is thrown by the RPC call itself.
 */
function deployedProgram(initial: JobsProgramRelease) {
  const program = { deployed: initial, failure: undefined as unknown };
  const simulateTransaction = vi.fn((wire: string) => ({
    send: async () => {
      if (program.failure instanceof Error) throw program.failure;
      if (program.failure) return { value: { err: program.failure } };
      const accepted = names(wire, MARK[program.deployed]);
      return { value: { err: accepted ? null : WRONG_RELEASE } };
    },
  }));
  const solana = { rpc: { simulateTransaction } } as never;
  const logger = { info: vi.fn() };
  const build = createBuildForDeployedRelease(solana, logger);
  return { program, simulateTransaction, logger, build };
}

describe('createBuildForDeployedRelease', () => {
  it('builds only for the legacy release while the legacy program runs', async () => {
    const { build, simulateTransaction } = deployedProgram('legacy');
    const builds = releaseBuilds();

    expect(await build(builds, SIMULATION_PAYER)).toEqual(buildFor('legacy'));
    expect(builds.current).not.toHaveBeenCalled();
    expect(simulateTransaction).toHaveBeenCalledTimes(1);
  });

  it('switches to the current release once the program only accepts its builds', async () => {
    const { build, logger } = deployedProgram('current');

    expect(await build(releaseBuilds(), SIMULATION_PAYER)).toEqual(buildFor('current'));
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('current'));

    const next = releaseBuilds();
    expect(await build(next, SIMULATION_PAYER)).toEqual(buildFor('current'));
    expect(next.legacy).not.toHaveBeenCalled();
  });

  it('switches back to the legacy release when the program is rolled back', async () => {
    const { build, program } = deployedProgram('current');
    await build(releaseBuilds(), SIMULATION_PAYER);

    program.deployed = 'legacy';
    expect(await build(releaseBuilds(), SIMULATION_PAYER)).toEqual(buildFor('legacy'));

    program.deployed = 'current';
    expect(await build(releaseBuilds(), SIMULATION_PAYER)).toEqual(buildFor('current'));
  });

  it('keeps the release when the program rejects both builds for a reason of its own', async () => {
    const { build, program } = deployedProgram('current');
    await build(releaseBuilds(), SIMULATION_PAYER);

    program.failure = NO_FUNDS_FOR_FEE;
    expect(await build(releaseBuilds(), SIMULATION_PAYER)).toEqual(buildFor('current'));

    program.failure = undefined;
    const next = releaseBuilds();
    await build(next, SIMULATION_PAYER);
    expect(next.legacy).not.toHaveBeenCalled();
  });

  it('simulates every instruction of a group, in one transaction', async () => {
    const { build, simulateTransaction } = deployedProgram('legacy');
    const setupProgram = AddressFactory.create(905);
    const setup = { programAddress: setupProgram, data: new Uint8Array([1]) };

    await build(
      {
        current: async () => [setup, buildFor('current')],
        legacy: async () => [setup, buildFor('legacy')],
      },
      SIMULATION_PAYER
    );
    expect(names(simulateTransaction.mock.calls[0][0], setupProgram)).toBe(true);
  });

  it('passes on an error of the RPC itself', async () => {
    const { build, program } = deployedProgram('legacy');
    program.failure = new Error('connection refused');

    await expect(build(releaseBuilds(), SIMULATION_PAYER)).rejects.toThrow('connection refused');
  });

  it('lets the given payer pay for the simulation', async () => {
    const { build, simulateTransaction } = deployedProgram('legacy');
    await build(releaseBuilds(), SIMULATION_PAYER);
    expect(names(simulateTransaction.mock.calls[0][0], SIMULATION_PAYER)).toBe(true);
  });

  it("lets the client's own fee payer pay for the simulation", async () => {
    const { simulateTransaction } = deployedProgram('legacy');
    const clientFeePayer = AddressFactory.create(904);
    const solana = { rpc: { simulateTransaction }, feePayer: { address: clientFeePayer } } as never;

    await createBuildForDeployedRelease(solana, { info: vi.fn() })(
      releaseBuilds(),
      SIMULATION_PAYER
    );
    expect(names(simulateTransaction.mock.calls[0][0], clientFeePayer)).toBe(true);
    expect(names(simulateTransaction.mock.calls[0][0], SIMULATION_PAYER)).toBe(false);
  });

  it('simulates without signatures against a recent blockhash', async () => {
    const { build, simulateTransaction } = deployedProgram('legacy');

    await build(releaseBuilds(), SIMULATION_PAYER);
    expect(simulateTransaction).toHaveBeenCalledWith(expect.any(String), {
      encoding: 'base64',
      sigVerify: false,
      replaceRecentBlockhash: true,
    });
  });
});
