import type { Address, TransactionSigner } from '@solana/kit';
import type { getExtendInstruction } from '@nosana/jobs-program';
import type { InstructionsHelperParams } from './types.js';
import type { LegacyLayout } from '../legacyLayout.js';
import type { CreateATAInstruction } from './finish.js';

export type ExtendParams = {
  job: Address;
  /**
   * Seconds added to the job's timeout. The upgraded jobs program caps a job at one market
   * timeout of unworked time, so it may add less.
   */
  timeout: number | bigint;
  payer?: TransactionSigner;
};

export type ExtendInstruction =
  | ReturnType<typeof getExtendInstruction>
  | LegacyLayout<ReturnType<typeof getExtendInstruction>>;

/**
 * An extend, preceded by the creation of the node's NOS account when it has none: the upgraded
 * jobs program pays the node into it. The instructions must stay in one transaction.
 */
export type ExtendInstructions = [ExtendInstruction] | [CreateATAInstruction, ExtendInstruction];

export type Extend = (params: ExtendParams) => Promise<ExtendInstructions>;

/**
 * Extend a running job. The upgraded jobs program pays the node for the time it worked and starts
 * a new period at the market price. A queued job has no node to pay, so it is not extended.
 */
export async function extend(
  { job, timeout, payer }: ExtendParams,
  {
    config,
    deps,
    client,
    get,
    getRuns,
    getRequiredWallet,
    getStaticAccounts,
    getNosATA,
    matchDeployedLayout,
  }: InstructionsHelperParams
): Promise<ExtendInstructions> {
  try {
    const wallet = getRequiredWallet();
    // Use provided payer or fall back to wallet
    const nosPayer = payer ?? wallet;

    // Get Required accounts
    const [{ market, timeout: currentTimeout }, [run], associatedTokenAddress, staticAccounts] =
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
    const { jobsProgram, feeVault } = staticAccounts;
    const [vault, nodeUser] = await Promise.all([
      deps.solana.pda([market, config.nosTokenAddress], jobsProgram),
      getNosATA(run.node),
    ]);
    const createNodeUser = await deps.solana.getCreateATAInstructionIfNeeded(
      nodeUser,
      config.nosTokenAddress,
      run.node,
      wallet
    );
    const setup = createNodeUser ? [createNodeUser] : [];

    // Create the extend instruction
    const instruction = client.getExtendInstruction(
      {
        job,
        timeout: BigInt(currentTimeout) + BigInt(timeout),
        market: market,
        vault,
        payer: nosPayer,
        authority: wallet,
        user: associatedTokenAddress,
        run: run.address,
        nodeUser,
        feeVault,
      },
      {
        programAddress: jobsProgram,
      }
    );
    const deployed = await matchDeployedLayout('extend', instruction, nosPayer.address, setup);
    return [...setup, deployed] as ExtendInstructions;
  } catch (err) {
    const errorMessage = `Failed to create extend instruction: ${err instanceof Error ? err.message : String(err)}`;
    deps.logger.error(errorMessage);
    throw new Error(errorMessage);
  }
}
