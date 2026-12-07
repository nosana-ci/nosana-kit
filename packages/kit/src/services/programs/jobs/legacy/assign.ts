import { ipfsHashToSolBytesArray } from '@nosana/ipfs';
import { generateKeyPairSigner } from '@solana/kit';

import type { InstructionsHelperParams } from '../instructions/types.js';
import type { AssignParams } from '../instructions/assign.js';
import { resolveProjectAccess } from '../instructions/projectAccess.js';
import { getAssignInstruction } from '@nosana/jobs-program-legacy';

export type LegacyAssignInstruction = ReturnType<typeof getAssignInstruction>;

/** Build `assign` for the legacy jobs program, which takes the rewards accounts for its fee. */
export async function legacyAssign(
  { market, timeout, ipfsHash, node, payer }: AssignParams,
  {
    config,
    deps,
    client,
    getRequiredWallet,
    getStaticAccounts,
    getNosATA,
  }: InstructionsHelperParams
): Promise<LegacyAssignInstruction> {
  try {
    const wallet = getRequiredWallet();
    const nosPayer = payer ?? wallet;

    const [jobKey, runKey, user, { jobsProgram, ...rewards }] = await Promise.all([
      generateKeyPairSigner(),
      generateKeyPairSigner(),
      getNosATA(nosPayer.address),
      getStaticAccounts(),
    ]);
    const [vault, projectAccess] = await Promise.all([
      deps.solana.pda([market, config.nosTokenAddress], jobsProgram),
      resolveProjectAccess({ deps, client }, wallet.address, market, jobsProgram),
    ]);

    return getAssignInstruction(
      {
        job: jobKey,
        run: runKey,
        market,
        node,
        ipfsJob: new Uint8Array(ipfsHashToSolBytesArray(ipfsHash)),
        timeout,
        user,
        vault,
        payer: nosPayer,
        authority: wallet,
        rewardsReflection: rewards.rewardsReflection,
        rewardsVault: rewards.rewardsVault,
        rewardsProgram: rewards.rewardsProgram,
        ...projectAccess,
      },
      { programAddress: jobsProgram }
    );
  } catch (err) {
    const errorMessage = `Failed to create assign instruction: ${err instanceof Error ? err.message : String(err)}`;
    deps.logger.error(errorMessage);
    throw new Error(errorMessage);
  }
}
