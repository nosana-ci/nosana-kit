import {
  type Address,
  type Instruction,
  type Rpc,
  type SimulateTransactionApi,
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
} from '@solana/kit';

import type { Logger } from '../../../../logger/Logger.js';
import type { SolanaService } from '../../../solana/index.js';

/** The jobs program releases the kit builds for while the legacy one is still deployed. */
export type JobsProgramRelease = 'legacy' | 'current';

/** What one release builds: an instruction, or a group sent in one transaction. */
type Build = Instruction | readonly Instruction[];

/** How to build an instruction for each release. A build is only made when it is tried. */
export interface ReleaseBuilds<Current extends Build, Legacy extends Build> {
  current: () => Promise<Current>;
  legacy: () => Promise<Legacy>;
}

/**
 * Builds for the deployed jobs program release. `simulationPayer` pays for the simulation
 * unless the client has a fee payer of its own.
 */
export type BuildForDeployedRelease = <Current extends Build, Legacy extends Build>(
  builds: ReleaseBuilds<Current, Legacy>,
  simulationPayer: Address
) => Promise<Current | Legacy>;

/** Never checked: the simulation replaces it with a recent blockhash. */
const PLACEHOLDER_BLOCKHASH = blockhash('11111111111111111111111111111111');

/**
 * Keeps track of the deployed release, so callers keep working across the program upgrade and
 * a rollback of it without a coordinated release. Each build is simulated in the release seen
 * last, starting with `legacy`. When the program rejects it, the other release's build is
 * simulated, and the release switches only when the program accepts that one. When it rejects
 * both, the failure is not the release's: the build of the release seen last is returned, so
 * sending it reports the program's error.
 */
export function createBuildForDeployedRelease(
  solana: Pick<SolanaService, 'rpc' | 'feePayer'>,
  logger: Pick<Logger, 'info'>
): BuildForDeployedRelease {
  let deployed: JobsProgramRelease = 'legacy';

  return async (builds, simulationPayer) => {
    const feePayer = solana.feePayer?.address ?? simulationPayer;
    const seenLast = await builds[deployed]();
    if (await isAccepted(solana.rpc, seenLast, feePayer)) return seenLast;

    const other = otherRelease(deployed);
    const otherBuild = await builds[other]();
    if (!(await isAccepted(solana.rpc, otherBuild, feePayer))) return seenLast;

    logger.info(`The jobs program runs the ${other} release, building for it from now on`);
    deployed = other;
    return otherBuild;
  };
}

function otherRelease(release: JobsProgramRelease): JobsProgramRelease {
  return release === 'legacy' ? 'current' : 'legacy';
}

async function isAccepted(
  rpc: Rpc<SimulateTransactionApi>,
  build: Build,
  feePayer: Address
): Promise<boolean> {
  const instructions = Array.isArray(build) ? build : [build];
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(feePayer, m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash: PLACEHOLDER_BLOCKHASH, lastValidBlockHeight: 0n },
        m
      ),
    (m) => appendTransactionMessageInstructions(instructions, m)
  );
  const { value } = await rpc
    .simulateTransaction(getBase64EncodedWireTransaction(compileTransaction(message)), {
      encoding: 'base64',
      sigVerify: false,
      replaceRecentBlockhash: true,
    })
    .send();
  return value.err === null;
}
