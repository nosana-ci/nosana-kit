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

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function ensureDir(p: string) {
  if (!existsSync(p)) mkdirSync(p, { recursive: true });
}

async function main() {
  // Load IDLs
  const idlDir = path.resolve(__dirname, '..', 'idl');
  const idlJobsPath = path.join(idlDir, 'nosana_jobs.json');
  const idlStakingPath = path.join(idlDir, 'nosana_stake.json');
  const idlMerkleDistributorPath = path.join(idlDir, 'merkle_distributor.json');
  const idlRewardsPath = path.join(idlDir, 'nosana_rewards.json');
  const idlPoolsPath = path.join(idlDir, 'nosana_pools.json');

  if (!existsSync(idlJobsPath)) {
    throw new Error(`IDL file not found: ${idlJobsPath}`);
  }
  if (!existsSync(idlStakingPath)) {
    throw new Error(`IDL file not found: ${idlStakingPath}`);
  }
  if (!existsSync(idlMerkleDistributorPath)) {
    throw new Error(`IDL file not found: ${idlMerkleDistributorPath}`);
  }
  if (!existsSync(idlRewardsPath)) {
    throw new Error(`IDL file not found: ${idlRewardsPath}`);
  }
  if (!existsSync(idlPoolsPath)) {
    throw new Error(`IDL file not found: ${idlPoolsPath}`);
  }

  const anchorJobsIdl = JSON.parse(readFileSync(idlJobsPath, 'utf-8'));
  const anchorStakingIdl = JSON.parse(readFileSync(idlStakingPath, 'utf-8'));
  const merkleDistributorIdl = JSON.parse(readFileSync(idlMerkleDistributorPath, 'utf-8'));
  const anchorRewardsIdl = JSON.parse(readFileSync(idlRewardsPath, 'utf-8'));
  const anchorPoolsIdl = JSON.parse(readFileSync(idlPoolsPath, 'utf-8'));

  // Generate into package/src/ so we don't overwrite package.json, tsconfig.json, etc.
  const codamaJobs = createFromRoot(rootNodeFromAnchor(anchorJobsIdl as AnchorIdl));

  const jobsPath = path.join(__dirname, '..', 'packages', 'generated_clients', 'jobs', 'src');
  ensureDir(jobsPath);
  await codamaJobs.accept(renderJavaScriptVisitor(jobsPath));
  console.log('Processing enums in jobs...');
  processEnumsInDirectory(jobsPath);
  const accountIndices = codamaJobs.accept(createAccountIndicesVisitor());
  injectAccountIndicesIntoFiles(jobsPath, accountIndices);
  renderIdlConstants(anchorJobsIdl.constants, jobsPath);

  const codamaStaking = createFromRoot(rootNodeFromAnchor(anchorStakingIdl as AnchorIdl));

  const stakingPath = path.join(__dirname, '..', 'packages', 'generated_clients', 'stake', 'src');
  ensureDir(stakingPath);
  await codamaStaking.accept(renderJavaScriptVisitor(stakingPath));
  console.log('Processing enums in staking...');
  processEnumsInDirectory(stakingPath);
  const stakingAccountIndices = codamaStaking.accept(createAccountIndicesVisitor());
  injectAccountIndicesIntoFiles(stakingPath, stakingAccountIndices);
  renderIdlConstants(anchorStakingIdl.constants, stakingPath);

  const codamaMerkleDistributor = createFromRoot(
    rootNodeFromAnchor(merkleDistributorIdl as AnchorIdl)
  );

  const merkleDistributorPath = path.join(
    __dirname,
    '..',
    'packages',
    'generated_clients',
    'merkle_distributor',
    'src'
  );
  ensureDir(merkleDistributorPath);
  await codamaMerkleDistributor.accept(renderJavaScriptVisitor(merkleDistributorPath));
  console.log('Processing enums in merkle_distributor...');
  processEnumsInDirectory(merkleDistributorPath);
  const merkleAccountIndices = codamaMerkleDistributor.accept(createAccountIndicesVisitor());
  injectAccountIndicesIntoFiles(merkleDistributorPath, merkleAccountIndices);
  renderIdlConstants(merkleDistributorIdl.constants, merkleDistributorPath);

  const codamaRewards = createFromRoot(rootNodeFromAnchor(anchorRewardsIdl as AnchorIdl));

  const rewardsPath = path.join(__dirname, '..', 'packages', 'generated_clients', 'rewards', 'src');
  ensureDir(rewardsPath);
  await codamaRewards.accept(renderJavaScriptVisitor(rewardsPath));
  console.log('Processing enums in rewards...');
  processEnumsInDirectory(rewardsPath);
  const rewardsAccountIndices = codamaRewards.accept(createAccountIndicesVisitor());
  injectAccountIndicesIntoFiles(rewardsPath, rewardsAccountIndices);
  renderIdlConstants(anchorRewardsIdl.constants, rewardsPath);

  const codamaPools = createFromRoot(rootNodeFromAnchor(anchorPoolsIdl as AnchorIdl));

  const poolsPath = path.join(__dirname, '..', 'packages', 'generated_clients', 'pools', 'src');
  ensureDir(poolsPath);
  await codamaPools.accept(renderJavaScriptVisitor(poolsPath));
  console.log('Processing enums in pools...');
  processEnumsInDirectory(poolsPath);
  const poolsAccountIndices = codamaPools.accept(createAccountIndicesVisitor());
  injectAccountIndicesIntoFiles(poolsPath, poolsAccountIndices);
  renderIdlConstants(anchorPoolsIdl.constants, poolsPath);

  console.log('✅ Client generation, enum conversion, and account indices complete!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
