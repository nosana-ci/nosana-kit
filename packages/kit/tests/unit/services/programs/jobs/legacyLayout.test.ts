import { describe, it, expect } from 'vitest';
import { type Address, type Instruction, AccountRole } from '@solana/kit';
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import {
  ASSIGN_INSTRUCTION_ACCOUNTS,
  EXTEND_INSTRUCTION_ACCOUNTS,
  LIST_INSTRUCTION_ACCOUNTS,
} from '@nosana/jobs-program';

import {
  type LayoutDependentInstructionName,
  toLegacyLayout,
  toUpgradedLayout,
} from '../../../../../src/services/programs/jobs/legacyLayout.js';
import { AddressFactory } from '../../../setup/index.js';

// The account order of the jobs program before the upgrade (IDL v2.2.12).
const LEGACY_ACCOUNT_ORDER: Record<LayoutDependentInstructionName, string[]> = {
  list: [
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
  ],
  assign: [
    'job',
    'market',
    'run',
    'node',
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
  ],
  extend: [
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
  ],
};

const UPGRADED_LAYOUT_ACCOUNTS = {
  list: LIST_INSTRUCTION_ACCOUNTS,
  assign: ASSIGN_INSTRUCTION_ACCOUNTS,
  extend: EXTEND_INSTRUCTION_ACCOUNTS,
};

const ALL_NAMES = [
  ...new Set([
    ...Object.values(LEGACY_ACCOUNT_ORDER).flat(),
    ...Object.values(UPGRADED_LAYOUT_ACCOUNTS).flatMap(Object.keys),
  ]),
];
// The layouts are told apart by where the token program sits, so it keeps its real address.
const ADDRESS_OF = new Map(
  ALL_NAMES.map((name, i) => [
    name,
    name === 'tokenProgram' ? TOKEN_PROGRAM_ADDRESS : AddressFactory.create(500 + i),
  ])
);
const PROGRAM = AddressFactory.create(1);
const NAME_OF = new Map([...ADDRESS_OF].map(([name, address]) => [address, name]));

const REWARDS = {
  rewardsReflection: ADDRESS_OF.get('rewardsReflection')!,
  rewardsVault: ADDRESS_OF.get('rewardsVault')!,
  rewardsProgram: ADDRESS_OF.get('rewardsProgram')!,
};

function upgradedLayoutInstruction(
  name: LayoutDependentInstructionName,
  addressOf: (account: string) => Address = (account) => ADDRESS_OF.get(account) as Address
): Instruction {
  const accounts = Object.keys(UPGRADED_LAYOUT_ACCOUNTS[name]).map((account) => ({
    address: addressOf(account),
    role: AccountRole.READONLY,
  }));
  return { programAddress: PROGRAM, accounts, data: new Uint8Array([7]) };
}

const accountNames = (instruction: Pick<Instruction, 'accounts'>) =>
  (instruction.accounts ?? []).map(({ address }) => NAME_OF.get(address));

describe.each(['list', 'assign', 'extend'] as const)('%s layouts', (name) => {
  it('rewrites the upgraded layout into the legacy account order', () => {
    const legacy = toLegacyLayout(name, upgradedLayoutInstruction(name), REWARDS);
    expect(accountNames(legacy)).toEqual(LEGACY_ACCOUNT_ORDER[name]);
  });

  it('marks the inserted rewards reflection and vault writable', () => {
    const legacy = toLegacyLayout(name, upgradedLayoutInstruction(name), REWARDS);
    const role = (account: string) =>
      legacy.accounts.find(({ address }) => address === ADDRESS_OF.get(account))?.role;
    expect(role('rewardsReflection')).toBe(AccountRole.WRITABLE);
    expect(role('rewardsVault')).toBe(AccountRole.WRITABLE);
    expect(role('rewardsProgram')).toBe(AccountRole.READONLY);
  });

  it('keeps the instruction data', () => {
    const upgraded = upgradedLayoutInstruction(name);
    expect(toLegacyLayout(name, upgraded, REWARDS).data).toBe(upgraded.data);
  });

  it('rewrites a legacy instruction back into the upgraded layout, its missing accounts as not passed', () => {
    const legacy = toLegacyLayout(name, upgradedLayoutInstruction(name), REWARDS);
    const notPassed = upgradedLayoutInstruction(name, (account) =>
      LEGACY_ACCOUNT_ORDER[name].includes(account) ? (ADDRESS_OF.get(account) as Address) : PROGRAM
    );
    expect(toUpgradedLayout(name, legacy)).toEqual(notPassed);
  });

  it('leaves an upgraded layout instruction unchanged', () => {
    const upgraded = upgradedLayoutInstruction(name);
    expect(toUpgradedLayout(name, upgraded)).toBe(upgraded);
  });
});

it('only drops the accounts of a period from a legacy extend', () => {
  const missing = Object.keys(EXTEND_INSTRUCTION_ACCOUNTS).filter(
    (account) => !LEGACY_ACCOUNT_ORDER.extend.includes(account)
  );
  expect(missing).toEqual(['run', 'nodeUser', 'feeVault']);
});
