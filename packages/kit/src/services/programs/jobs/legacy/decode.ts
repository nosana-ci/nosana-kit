import type { Address, Instruction } from '@solana/kit';
import { TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';

import {
  parseAssignInstruction,
  parseExtendInstruction,
  parseListInstruction,
} from '@nosana/jobs-program/legacy';

/** A legacy instruction's accounts, labelled by the legacy program's names, and its arguments. */
export type ParsedLegacyInstruction = {
  accounts: Record<string, { address: Address } | undefined>;
  data: Record<string, unknown>;
};

type LegacyParser = (instruction: Instruction) => ParsedLegacyInstruction;

// The casts bridge each parser's generic signature to a uniform one, as in the current decoder.
const LEGACY_PARSERS: Record<string, LegacyParser> = {
  list: parseListInstruction as unknown as LegacyParser,
  assign: parseAssignInstruction as unknown as LegacyParser,
  extend: parseExtendInstruction as unknown as LegacyParser,
};

/**
 * Parse `instruction` as the legacy jobs program's `name` instruction, or return `undefined`
 * when it is not one. A current instruction has fewer accounts than the legacy parser needs, or
 * (a current `extend`, which has as many) no token program where the legacy layout holds it.
 */
export function parseLegacyJobsInstruction(
  name: string,
  instruction: Instruction
): ParsedLegacyInstruction | undefined {
  const parse = LEGACY_PARSERS[name];
  if (!parse) return undefined;
  try {
    const parsed = parse(instruction);
    return parsed.accounts.tokenProgram?.address === TOKEN_PROGRAM_ADDRESS ? parsed : undefined;
  } catch {
    return undefined;
  }
}
