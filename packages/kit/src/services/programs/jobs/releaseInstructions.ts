import type { ListInstruction } from './instructions/list.js';
import type { AssignInstruction } from './instructions/assign.js';
import type { ExtendInstructions } from './instructions/extend.js';
import type { LegacyListInstruction } from './legacy/list.js';
import type { LegacyAssignInstruction } from './legacy/assign.js';
import type { LegacyExtendInstruction } from './legacy/extend.js';

export type { LegacyListInstruction, LegacyAssignInstruction, LegacyExtendInstruction };

/**
 * What `jobs.list` builds: for the current jobs program, or for the legacy one while it is still
 * deployed. Retiring the legacy program narrows it to the current instruction.
 */
export type JobsListInstruction = ListInstruction | LegacyListInstruction;

/** What `jobs.assign` builds, for the current or the legacy jobs program. */
export type JobsAssignInstruction = AssignInstruction | LegacyAssignInstruction;

/** What `jobs.extend` builds, for the current or the legacy jobs program. */
export type JobsExtendInstructions = ExtendInstructions | [LegacyExtendInstruction];
