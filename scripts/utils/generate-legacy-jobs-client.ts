import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createFromRoot } from 'codama';
import { rootNodeFromAnchor, type AnchorIdl } from '@codama/nodes-from-anchor';
import { renderVisitor as renderJavaScriptVisitor } from '@codama/renderers-js';

import { processEnumsInDirectory } from './convert-typescript-enums-to-const.ts';

/**
 * The instructions whose accounts differ between the legacy jobs program and the current one.
 * Every other instruction is built with the current client on both programs.
 */
const CHANGED_INSTRUCTIONS = ['list', 'assign', 'extend'];

/**
 * Generate the client of the legacy jobs program, still deployed until the current one replaces
 * it, into `packages/generated_clients/jobs/src/legacy` (exported as `@nosana/jobs-program/legacy`).
 * It holds only the instructions that changed. Delete this file, its call,
 * `idl/nosana_jobs_legacy.json`, that subfolder, and the `./legacy` export in
 * `packages/generated_clients/jobs/package.json` when retiring the legacy program.
 */
export async function generateLegacyJobsClient(idlDir: string, repoRoot: string): Promise<void> {
  const idl = JSON.parse(readFileSync(path.join(idlDir, 'nosana_jobs_legacy.json'), 'utf-8'));
  const changedOnly = {
    ...idl,
    instructions: idl.instructions.filter(({ name }: { name: string }) =>
      CHANGED_INSTRUCTIONS.includes(name)
    ),
    accounts: [],
    types: [],
    errors: [],
    events: [],
  };

  const clientPath = path.join(repoRoot, 'packages/generated_clients/jobs/src/legacy');
  await createFromRoot(rootNodeFromAnchor(changedOnly as AnchorIdl)).accept(
    renderJavaScriptVisitor(clientPath)
  );
  // as for the published clients: the kit runs as Node ESM, which needs the `.js` extensions
  processEnumsInDirectory(clientPath);
}
