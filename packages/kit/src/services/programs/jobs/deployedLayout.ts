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

import type { Logger } from '../../../logger/Logger.js';
import type { SolanaService } from '../../solana/index.js';
import {
  type LayoutDependentInstructionName,
  type LegacyLayout,
  type RewardsAccounts,
  toLegacyLayout,
} from './legacyLayout.js';

/**
 * The jobs program releases the kit builds for: `legacy` routes the network fee through the
 * rewards program, `upgraded` charges it per period of run time and is the release the generated
 * client builds.
 */
export type JobsProgramRelease = 'legacy' | 'upgraded';

/** Never checked: the simulation replaces it with a recent blockhash. */
const PLACEHOLDER_BLOCKHASH = blockhash('11111111111111111111111111111111');

/**
 * Returns the instruction in the layout of the deployed jobs program: `instruction`, which is in
 * the `upgraded` layout, or its `legacy` rewrite. `simulationPayer` pays for the simulation unless
 * the client has a fee payer of its own. `setup` are the instructions that run before it in its
 * transaction, such as creating an account it pays into; they are simulated with it.
 */
export type MatchDeployedLayout = <T extends Instruction>(
  name: LayoutDependentInstructionName,
  instruction: T,
  simulationPayer: Address,
  setup?: readonly Instruction[]
) => Promise<T | LegacyLayout<T>>;

/**
 * Keeps track of the deployed release, so callers keep working across the program upgrade and
 * a rollback of it without a coordinated release. Each build is simulated in the release seen
 * last, starting with `legacy`. When the program rejects it, the other release's build is
 * simulated, and the release switches only when the program accepts that one. When it rejects
 * both, the failure is not the layout's: the build of the release seen last is returned, so
 * sending it reports the program's error.
 */
export function createMatchDeployedLayout(
  solana: Pick<SolanaService, 'rpc' | 'feePayer'>,
  getRewardsAccounts: () => Promise<RewardsAccounts>,
  logger: Pick<Logger, 'info'>
): MatchDeployedLayout {
  let deployed: JobsProgramRelease = 'legacy';

  return async (name, instruction, simulationPayer, setup = []) => {
    const builds = {
      upgraded: instruction,
      legacy: toLegacyLayout(name, instruction, await getRewardsAccounts()),
    };
    const feePayer = solana.feePayer?.address ?? simulationPayer;

    for (const release of [deployed, otherRelease(deployed)]) {
      if (!(await isAccepted(solana.rpc, [...setup, builds[release]], feePayer))) continue;
      if (release !== deployed) {
        logger.info(`The jobs program runs the ${release} release, building for it from now on`);
        deployed = release;
      }
      return builds[release];
    }

    return builds[deployed];
  };
}

function otherRelease(release: JobsProgramRelease): JobsProgramRelease {
  return release === 'legacy' ? 'upgraded' : 'legacy';
}

async function isAccepted(
  rpc: Rpc<SimulateTransactionApi>,
  instructions: Instruction[],
  feePayer: Address
): Promise<boolean> {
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
