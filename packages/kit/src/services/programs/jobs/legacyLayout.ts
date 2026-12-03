import { type AccountMeta, type Address, type Instruction, AccountRole } from '@solana/kit';
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import {
  ASSIGN_INSTRUCTION_ACCOUNTS,
  EXTEND_INSTRUCTION_ACCOUNTS,
  LIST_INSTRUCTION_ACCOUNTS,
} from '@nosana/jobs-program';

/**
 * The jobs instructions whose accounts differ between the program releases. The generated
 * client builds the `upgraded` layout; the `legacy` layout routes the network fee through the
 * rewards program and takes its accounts, and its `extend` lacks the accounts that pay out a
 * period. The instruction data is the same in both.
 */
export type LayoutDependentInstructionName = keyof typeof UPGRADED_ACCOUNTS;

/** A generated instruction rewritten into the `legacy` layout, which no longer matches its account tuple. */
export type LegacyLayout<T extends Instruction> = Omit<T, 'accounts'> & {
  accounts: readonly AccountMeta[];
};

export type RewardsAccounts = {
  rewardsReflection: Address;
  rewardsVault: Address;
  rewardsProgram: Address;
};

const UPGRADED_ACCOUNTS = {
  list: LIST_INSTRUCTION_ACCOUNTS,
  assign: ASSIGN_INSTRUCTION_ACCOUNTS,
  extend: EXTEND_INSTRUCTION_ACCOUNTS,
};

const REWARDS_ROLES: Record<keyof RewardsAccounts, AccountRole> = {
  rewardsReflection: AccountRole.WRITABLE,
  rewardsVault: AccountRole.WRITABLE,
  rewardsProgram: AccountRole.READONLY,
};

type LegacyAccountName<N extends LayoutDependentInstructionName> =
  | keyof (typeof UPGRADED_ACCOUNTS)[N]
  | keyof RewardsAccounts;

/** The accounts of each instruction in the `legacy` layout, in order. */
const LEGACY_ACCOUNTS = {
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
} as const satisfies { [N in LayoutDependentInstructionName]: readonly LegacyAccountName<N>[] };

/** Rewrite an `upgraded` layout instruction into the `legacy` layout. */
export function toLegacyLayout<T extends Instruction>(
  name: LayoutDependentInstructionName,
  instruction: T,
  rewards: RewardsAccounts
): LegacyLayout<T> {
  const upgraded: Record<string, number> = UPGRADED_ACCOUNTS[name];
  const accounts = instruction.accounts ?? [];
  return {
    ...instruction,
    accounts: LEGACY_ACCOUNTS[name].map((account) =>
      isRewardsAccount(account)
        ? { address: rewards[account], role: REWARDS_ROLES[account] }
        : accounts[upgraded[account]]
    ),
  };
}

/**
 * Rewrite a `legacy` layout instruction into the `upgraded` layout, so the generated parsers
 * label its accounts correctly. An account the `legacy` layout lacks is given as the program
 * address, which is how an account that was not passed is encoded. Instructions already in the
 * `upgraded` layout are returned unchanged.
 */
export function toUpgradedLayout(
  name: LayoutDependentInstructionName,
  instruction: Instruction
): Instruction {
  if (!isLegacyLayout(name, instruction)) return instruction;
  const legacy: readonly string[] = LEGACY_ACCOUNTS[name];
  const legacyAccounts = instruction.accounts ?? [];
  const notPassed = { address: instruction.programAddress, role: AccountRole.READONLY };

  const accounts: AccountMeta[] = [];
  for (const [account, index] of Object.entries(UPGRADED_ACCOUNTS[name])) {
    const legacyIndex = legacy.indexOf(account);
    accounts[index] = legacyIndex === -1 ? notPassed : legacyAccounts[legacyIndex];
  }
  return { ...instruction, accounts };
}

export function isLayoutDependent(name: string): name is LayoutDependentInstructionName {
  return Object.prototype.hasOwnProperty.call(UPGRADED_ACCOUNTS, name);
}

/** The layouts hold the token program at different positions, which tells them apart. */
function isLegacyLayout(name: LayoutDependentInstructionName, instruction: Instruction): boolean {
  const tokenProgram = LEGACY_ACCOUNTS[name].indexOf('tokenProgram');
  return instruction.accounts?.[tokenProgram]?.address === TOKEN_PROGRAM_ADDRESS;
}

function isRewardsAccount(account: string): account is keyof RewardsAccounts {
  return Object.prototype.hasOwnProperty.call(REWARDS_ROLES, account);
}
