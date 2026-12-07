import { vi } from 'vitest';
import * as programClient from '@nosana/jobs-program';
import { solBytesArrayToIpfsHash } from '@nosana/ipfs';

import type { InstructionsHelperParams } from '../../../../../../src/services/programs/jobs/instructions/types.js';
import { AddressFactory, MockClientFactory, sdkToProgramDeps } from '../../../../setup/index.js';

export const WALLET = { address: AddressFactory.create(160) };
export const PAYER = { address: AddressFactory.create(161) };
export const MARKET = AddressFactory.create(162);
export const VAULT = AddressFactory.create(163);
export const REWARDS = {
  rewardsReflection: AddressFactory.create(164),
  rewardsVault: AddressFactory.create(165),
  rewardsProgram: AddressFactory.create(166),
};
export const RUN = { address: AddressFactory.create(167), node: AddressFactory.create(168) };
export const IPFS_HASH = solBytesArrayToIpfsHash(Array(32).fill(1));

/** The NOS account of an owner, as a distinct address per owner. */
export const nosAccountOf = (owner: string) =>
  AddressFactory.create(owner === PAYER.address ? 170 : 171);

/** Helper params for a legacy builder, with `runs` as the job's runs. */
export function helperParams(runs: (typeof RUN)[] = [RUN]): InstructionsHelperParams {
  const sdk = MockClientFactory.createBasic();
  const deps = sdkToProgramDeps(sdk);
  deps.solana.pda = vi.fn(async () => VAULT) as never;
  vi.spyOn(programClient, 'fetchMaybeMarketSettingsAccount' as never).mockResolvedValue({
    exists: false,
  } as never);
  return {
    deps,
    config: sdk.config.programs,
    client: programClient,
    get: vi.fn(async () => ({ market: MARKET, timeout: 100 })),
    getRuns: vi.fn(async () => runs),
    getRequiredWallet: () => WALLET,
    getStaticAccounts: async () => ({
      jobsProgram: AddressFactory.create(169),
      feeVault: AddressFactory.create(172),
      ...REWARDS,
    }),
    getNosATA: async (owner: string) => nosAccountOf(owner),
  } as unknown as InstructionsHelperParams;
}

/** The addresses of a parsed instruction's accounts, by name. */
export function addressesOf(parsed: { accounts: Record<string, { address: string }> }) {
  return Object.fromEntries(
    Object.entries(parsed.accounts).map(([name, { address }]) => [name, address])
  );
}
