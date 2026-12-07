/* eslint-disable no-console */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'url';
import { createFromRoot } from 'codama';
import { rootNodeFromAnchor, AnchorIdl } from '@codama/nodes-from-anchor';
import { renderVisitor as renderJavaScriptVisitor } from '@codama/renderers-js';

import { processEnumsInDirectory } from './utils/convert-typescript-enums-to-const.ts';
import {
  createAccountIndicesVisitor,
  injectAccountIndicesIntoFiles,
} from './utils/generate-account-indices-visitor.ts';
import { renderIdlConstants } from './utils/render-idl-constants.ts';
import { generateLegacyJobsClient } from './utils/generate-legacy-jobs-client.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Each program's IDL and the generated client package it renders into, in generation order. */
const PROGRAMS = [
  { idl: 'nosana_jobs.json', client: 'jobs', label: 'jobs' },
  { idl: 'nosana_stake.json', client: 'stake', label: 'staking' },
  { idl: 'merkle_distributor.json', client: 'merkle_distributor', label: 'merkle_distributor' },
  { idl: 'nosana_rewards.json', client: 'rewards', label: 'rewards' },
  { idl: 'nosana_pools.json', client: 'pools', label: 'pools' },
];

const ROOT = path.join(__dirname, '..');
const IDL_DIR = path.resolve(ROOT, 'idl');

function ensureDir(p: string) {
  if (!existsSync(p)) mkdirSync(p, { recursive: true });
}

async function main() {
  const idlPaths = PROGRAMS.map(({ idl }) => path.join(IDL_DIR, idl));
  for (const idlPath of idlPaths) {
    if (!existsSync(idlPath)) throw new Error(`IDL file not found: ${idlPath}`);
  }

  for (const [i, program] of PROGRAMS.entries()) {
    await generateProgramClient(idlPaths[i], program.client, program.label);
    if (program.client === 'jobs') {
      console.log('Generating the legacy jobs client...');
      await generateLegacyJobsClient(IDL_DIR, ROOT);
    }
  }

  console.log('✅ Client generation, enum conversion, and account indices complete!');
}

/**
 * Render a program's client into `src/` of its generated client package, so its package.json and
 * tsconfig.json stay, then turn its enums into consts, add its account indices and its IDL
 * constants.
 */
async function generateProgramClient(idlPath: string, client: string, label: string) {
  const anchorIdl = JSON.parse(readFileSync(idlPath, 'utf-8'));
  const codama = createFromRoot(rootNodeFromAnchor(anchorIdl as AnchorIdl));

  const clientPath = path.join(ROOT, 'packages', 'generated_clients', client, 'src');
  ensureDir(clientPath);
  await codama.accept(renderJavaScriptVisitor(clientPath));
  console.log(`Processing enums in ${label}...`);
  processEnumsInDirectory(clientPath);
  injectAccountIndicesIntoFiles(clientPath, codama.accept(createAccountIndicesVisitor()));
  renderIdlConstants(anchorIdl.constants, clientPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
