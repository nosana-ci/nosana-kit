import type { InstructionsHelperParams } from '../instructions/types.js';
import type { ExtendParams } from '../instructions/extend.js';
import { getExtendInstruction } from '@nosana/jobs-program/legacy';

export type LegacyExtendInstruction = ReturnType<typeof getExtendInstruction>;

/**
 * Build `extend` for the legacy jobs program, which takes the rewards accounts for its fee and
 * pays the node only when the job ends, so it needs neither the run nor the node's NOS account.
 * Like the current one, it only extends a running job.
 */
export async function legacyExtend(
  { job, timeout, payer }: ExtendParams,
  {
    config,
    deps,
    get,
    getRuns,
    getRequiredWallet,
    getStaticAccounts,
    getNosATA,
  }: InstructionsHelperParams
): Promise<[LegacyExtendInstruction]> {
  try {
    const wallet = getRequiredWallet();
    const nosPayer = payer ?? wallet;

    const [{ market, timeout: currentTimeout }, [run], user, { jobsProgram, ...rewards }] =
      await Promise.all([
        get(job, false),
        getRuns({ job }),
        getNosATA(nosPayer.address),
        getStaticAccounts(),
      ]);
    if (!run) {
      throw new Error(
        'No job run account found for the specified job: only a running job can be extended'
      );
    }
    const vault = await deps.solana.pda([market, config.nosTokenAddress], jobsProgram);

    return [
      getExtendInstruction(
        {
          job,
          timeout: BigInt(currentTimeout) + BigInt(timeout),
          market,
          vault,
          payer: nosPayer,
          authority: wallet,
          user,
          rewardsReflection: rewards.rewardsReflection,
          rewardsVault: rewards.rewardsVault,
          rewardsProgram: rewards.rewardsProgram,
        },
        { programAddress: jobsProgram }
      ),
    ];
  } catch (err) {
    const errorMessage = `Failed to create extend instruction: ${err instanceof Error ? err.message : String(err)}`;
    deps.logger.error(errorMessage);
    throw new Error(errorMessage);
  }
}
