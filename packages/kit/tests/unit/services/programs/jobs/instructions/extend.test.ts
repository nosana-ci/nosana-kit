import { describe, it, expect, afterEach, vi } from 'vitest';
import * as programClient from '@nosana/jobs-program';

import { extend } from '../../../../../../src/services/programs/jobs/instructions/extend.js';
import { AddressFactory, MockClientFactory, sdkToProgramDeps } from '../../../../setup/index.js';

const CURRENT_TIMEOUT = 100;
const EXTENSION = 30;
const RUN = { address: AddressFactory.create(137), node: AddressFactory.create(138) };
const FEE_VAULT = AddressFactory.create(134);

/** The NOS account of an owner, as a distinct address per owner. */
const nosAccountOf = (owner: string) => `nos-of-${owner}`;

const CREATE_NODE_USER = { programAddress: AddressFactory.create(139), data: new Uint8Array([1]) };

function helperParamsFor(
  matchDeployedLayout: (...args: never[]) => Promise<unknown>,
  {
    runs = [RUN],
    nodeHasNosAccount = true,
  }: { runs?: (typeof RUN)[]; nodeHasNosAccount?: boolean } = {}
) {
  const sdk = MockClientFactory.createBasic();
  const wallet = { address: AddressFactory.create(130) };
  const deps = sdkToProgramDeps(sdk);
  deps.solana.getCreateATAInstructionIfNeeded = vi.fn(async () =>
    nodeHasNosAccount ? null : CREATE_NODE_USER
  ) as never;
  return {
    deps,
    config: sdk.config.programs,
    client: programClient,
    get: vi.fn(async () => ({ market: AddressFactory.create(131), timeout: CURRENT_TIMEOUT })),
    getRuns: vi.fn(async () => runs),
    getRequiredWallet: () => wallet,
    getStaticAccounts: async () => ({
      jobsProgram: sdk.config.programs.jobsAddress,
      rewardsProgram: sdk.config.programs.rewardsAddress,
      rewardsReflection: AddressFactory.create(132),
      rewardsVault: AddressFactory.create(133),
      feeVault: FEE_VAULT,
    }),
    getNosATA: async (owner: string) => nosAccountOf(owner),
    matchDeployedLayout,
  } as unknown as Parameters<typeof extend>[1];
}

const passThrough = async (_name: unknown, instruction: unknown) => instruction;

describe('extend instruction', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('extends the job by the given time on top of its current timeout', async () => {
    const extendSpy = vi.spyOn(programClient, 'getExtendInstruction');
    const job = AddressFactory.create(135);

    await extend({ job, timeout: EXTENSION }, helperParamsFor(passThrough));

    const args = extendSpy.mock.calls[0][0];
    expect(args.job).toBe(job);
    expect(args.timeout).toBe(BigInt(CURRENT_TIMEOUT + EXTENSION));
  });

  it("pays the period to the run's node and the fee to the fee vault", async () => {
    const extendSpy = vi.spyOn(programClient, 'getExtendInstruction');

    await extend(
      { job: AddressFactory.create(135), timeout: EXTENSION },
      helperParamsFor(passThrough)
    );

    const args = extendSpy.mock.calls[0][0];
    expect(args.run).toBe(RUN.address);
    expect(args.nodeUser).toBe(nosAccountOf(RUN.node));
    expect(args.feeVault).toBe(FEE_VAULT);
  });

  it('returns the instruction in the deployed layout, matched with the NOS payer', async () => {
    const payer = { address: AddressFactory.create(136) };
    const deployed = { accounts: [] };
    const matchDeployedLayout = vi.fn(async () => deployed);
    vi.spyOn(programClient, 'getExtendInstruction');

    const instructions = await extend(
      { job: AddressFactory.create(135), timeout: EXTENSION, payer: payer as never },
      helperParamsFor(matchDeployedLayout)
    );

    const built = vi.mocked(programClient.getExtendInstruction).mock.results[0].value;
    expect(matchDeployedLayout).toHaveBeenCalledWith('extend', built, payer.address, []);
    expect(instructions).toEqual([deployed]);
  });

  it("creates the node's NOS account first when it has none, and matches the extend after it", async () => {
    const deployed = { accounts: [] };
    const matchDeployedLayout = vi.fn(async () => deployed);

    const instructions = await extend(
      { job: AddressFactory.create(135), timeout: EXTENSION },
      helperParamsFor(matchDeployedLayout, { nodeHasNosAccount: false })
    );

    expect(instructions).toEqual([CREATE_NODE_USER, deployed]);
    expect(matchDeployedLayout).toHaveBeenCalledWith(
      'extend',
      expect.anything(),
      expect.anything(),
      [CREATE_NODE_USER]
    );
  });

  it('refuses a queued job, which has no run', async () => {
    await expect(
      extend(
        { job: AddressFactory.create(135), timeout: EXTENSION },
        helperParamsFor(passThrough, { runs: [] })
      )
    ).rejects.toThrow('only a running job can be extended');
  });
});
