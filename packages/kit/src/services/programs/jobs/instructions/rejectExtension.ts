import type { Address } from '@solana/kit';

import type { getRejectExtensionInstruction } from '@nosana/jobs-program';
import type { InstructionsHelperParams } from './types.js';

export type RejectExtensionParams = {
  job: Address;
};

export type RejectExtensionInstruction = ReturnType<typeof getRejectExtensionInstruction>;

export type RejectExtension = (
  params: RejectExtensionParams
) => Promise<RejectExtensionInstruction>;

/**
 * Reject further extensions of a job, as the node running it. Only the upgraded jobs program
 * has this instruction.
 */
export async function rejectExtension(
  { job }: RejectExtensionParams,
  { deps, client, getRuns, getRequiredWallet, getStaticAccounts }: InstructionsHelperParams
): Promise<RejectExtensionInstruction> {
  try {
    const wallet = getRequiredWallet();
    const [[run], { jobsProgram }] = await Promise.all([getRuns({ job }), getStaticAccounts()]);

    if (!run) {
      throw new Error('Cannot reject extension for a job with no active run');
    }

    return client.getRejectExtensionInstruction(
      { job, run: run.address, authority: wallet },
      { programAddress: jobsProgram }
    );
  } catch (err) {
    const errorMessage = `Failed to create reject extension instruction: ${err instanceof Error ? err.message : String(err)}`;
    deps.logger.error(errorMessage);
    throw new Error(errorMessage);
  }
}
