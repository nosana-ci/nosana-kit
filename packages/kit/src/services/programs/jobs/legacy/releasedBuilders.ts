import type { ProgramDeps } from '../../../../types.js';
import type { InstructionsHelperParams } from '../instructions/types.js';
import { type ListParams, list } from '../instructions/list.js';
import { type AssignParams, assign } from '../instructions/assign.js';
import { type ExtendParams, extend } from '../instructions/extend.js';
import type {
  JobsAssignInstruction,
  JobsExtendInstructions,
  JobsListInstruction,
} from '../releaseInstructions.js';
import { createBuildForDeployedRelease } from './deployedRelease.js';
import { legacyList } from './list.js';
import { legacyAssign } from './assign.js';
import { legacyExtend } from './extend.js';

/** The builders of the instructions that changed, each building for the deployed release. */
export interface ReleasedBuilders {
  list(params: ListParams, helper: InstructionsHelperParams): Promise<JobsListInstruction>;
  assign(params: AssignParams, helper: InstructionsHelperParams): Promise<JobsAssignInstruction>;
  extend(params: ExtendParams, helper: InstructionsHelperParams): Promise<JobsExtendInstructions>;
}

/**
 * Builders for `list`, `assign` and `extend` that build for whichever jobs program release is
 * deployed, sharing one release switch. The NOS payer pays for the simulation that tells it.
 */
export function createReleasedBuilders(
  deps: Pick<ProgramDeps, 'solana' | 'logger'>
): ReleasedBuilders {
  const buildForDeployedRelease = createBuildForDeployedRelease(deps.solana, deps.logger);

  return {
    list: (params, helper) =>
      buildForDeployedRelease(
        { current: () => list(params, helper), legacy: () => legacyList(params, helper) },
        (params.payer ?? helper.getRequiredWallet()).address
      ),
    assign: (params, helper) =>
      buildForDeployedRelease(
        { current: () => assign(params, helper), legacy: () => legacyAssign(params, helper) },
        (params.payer ?? helper.getRequiredWallet()).address
      ),
    extend: (params, helper) =>
      buildForDeployedRelease(
        { current: () => extend(params, helper), legacy: () => legacyExtend(params, helper) },
        (params.payer ?? helper.getRequiredWallet()).address
      ),
  };
}
