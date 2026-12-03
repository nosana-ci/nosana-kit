import { ipfsHashToSolBytesArray } from '@nosana/ipfs';
import { generateKeyPairSigner } from '@solana/kit';

import type { InstructionsHelperParams } from '../instructions/types.js';
import type { ListParams } from '../instructions/list.js';
import { resolveProjectAccess } from '../instructions/projectAccess.js';
import { getListInstruction } from '@nosana/jobs-program-legacy';

export type LegacyListInstruction = ReturnType<typeof getListInstruction>;

/** Build `list` for the legacy jobs program, which takes the rewards accounts for its fee. */
export async function legacyList(
  { market, timeout, ipfsHash, payer }: ListParams,
  {
    config,
    deps,
    client,
    getRequiredWallet,
    getStaticAccounts,
    getNosATA,
  }: InstructionsHelperParams
): Promise<LegacyListInstruction> {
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

    return getListInstruction(
      {
        job: jobKey,
        run: runKey,
        market,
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
    const errorMessage = `Failed to create list instruction: ${err instanceof Error ? err.message : String(err)}`;
    deps.logger.error(errorMessage);
    throw new Error(errorMessage);
  }
}
