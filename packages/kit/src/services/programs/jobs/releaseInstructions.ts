import type { ListInstruction } from './instructions/list.js';
import type { AssignInstruction } from './instructions/assign.js';
import type { ExtendInstructions } from './instructions/extend.js';

/** What `jobs.list` builds. */
export type JobsListInstruction = ListInstruction;

/** What `jobs.assign` builds. */
export type JobsAssignInstruction = AssignInstruction;

/** What `jobs.extend` builds. */
export type JobsExtendInstructions = ExtendInstructions;
