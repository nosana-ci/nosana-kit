import { describe, expect, it } from 'vitest';
import {
  findAssociatedTokenPda,
  getCloseAccountInstruction,
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getTransferInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from '@solana-program/token';
import { JobsClient } from '@nosana/kit';
import { getScenarioClient, type Address, type NosanaClient } from '../../src/index.js';

const JOB_TIMEOUT = 60;
const EXTENSION = 30;
const IPFS_HASH = 'QmVp8m3Uq1Cm6JJ3NsuTMSGLNnqXa1mC85uV7YxBREQ78p';

const JOB_PRICE = 1_000_000n; // raw NOS per second
// Longer than the jobs, as the upgraded program caps a job at one market timeout of unworked time.
const MARKET_TIMEOUT = 120;

interface PricedMarket {
  market: Address;
  /** The NOS account of the fee wallet, which receives the network fee. */
  feeVault: Address;
  /** The NOS balance of an account. */
  tokens: (account: Address) => Promise<bigint>;
}

/**
 * Open a priced market with `node` queued as its node, by default the project itself, and make
 * sure the fee vault exists.
 */
async function openPricedMarket(
  client: NosanaClient,
  node: NosanaClient = client
): Promise<PricedMarket> {
  const { nosTokenAddress } = client.config.programs;

  // The upgraded program needs the fee wallet's NOS account; it is created once, at deploy.
  await client.solana.buildSignAndSend(
    await getCreateAssociatedTokenIdempotentInstructionAsync({
      payer: client.wallet!,
      owner: JobsClient.FEE_WALLET,
      mint: nosTokenAddress,
    })
  );
  const [feeVault] = await findAssociatedTokenPda({
    mint: nosTokenAddress,
    owner: JobsClient.FEE_WALLET,
    tokenProgram: TOKEN_PROGRAM_ADDRESS,
  });

  const openIx = await client.jobs.createMarket({
    jobPrice: JOB_PRICE,
    jobTimeout: MARKET_TIMEOUT,
  });
  await client.solana.buildSignAndSend(openIx);
  const market = JobsClient.parseOpenInstruction(openIx).accounts.market.address;
  try {
    await node.stake.getByOwner();
  } catch {
    await node.solana.buildSignAndSend(await node.stake.stake({ amount: 0, days: 14 }));
  }
  await node.solana.buildSignAndSend(await node.jobs.work({ market }));

  const tokens = async (account: Address) =>
    BigInt((await client.solana.rpc.getTokenAccountBalance(account).send()).value.amount);
  return { market, feeVault, tokens };
}

// Runs against either jobs program release: the job's `feeFraction` is 0 before the upgrade. Both
// tests count what the fee vault receives, so they share this file to run one at a time.
describe('scenario: network fee', () => {
  it('settles a priced job: the node is paid its run time, the fee vault the fee on top', async () => {
    const client = await getScenarioClient();
    const wallet = client.wallet!;
    const { market, feeVault, tokens } = await openPricedMarket(client);

    const walletBefore = await client.nos.getBalance();
    const feeVaultBefore = await tokens(feeVault);

    const assignIx = await client.jobs.assign({
      market,
      node: wallet.address,
      timeout: JOB_TIMEOUT,
      ipfsHash: IPFS_HASH,
    });
    await client.solana.buildSignAndSend(assignIx);
    const job = JobsClient.parseAssignInstruction(assignIx).accounts.job.address;
    await client.solana.buildSignAndSend(await client.jobs.extend({ job, timeout: EXTENSION }));

    // Let the job run so the node is owed something, then settle it.
    await new Promise((resolve) => setTimeout(resolve, 3000));
    await client.solana.buildSignAndSend(
      await client.jobs.finish({ job, ipfsResultsHash: IPFS_HASH })
    );

    const { feeFraction, timeStart, timeEnd, timeout } = await client.jobs.get(job, false);
    const payout = JOB_PRICE * BigInt(Math.min(timeEnd - timeStart, timeout));
    const fee = feeFraction ? payout / BigInt(feeFraction) : 0n;

    expect(payout).toBeGreaterThan(0n);
    expect((await tokens(feeVault)) - feeVaultBefore).toBe(fee);
    // the wallet paid the escrow, then got the payout as node and the rest back as payer
    expect(await client.nos.getBalance()).toBe(walletBefore - fee);

    await client.solana.buildSignAndSend(await client.jobs.closeMarket({ market }));
  }, 60_000);

  // The legacy program neither pays out on extend nor lets a node reject extensions.
  it("pays the node and the fee for the time worked on extend, creating the node's NOS account, until the node rejects extensions", async (context) => {
    const project = await getScenarioClient();
    const node = await getScenarioClient({ key: 'extension-node' });
    const { market, feeVault, tokens } = await openPricedMarket(project, node);

    const assignIx = await project.jobs.assign({
      market,
      node: node.wallet!.address,
      timeout: JOB_TIMEOUT,
      ipfsHash: IPFS_HASH,
    });
    await project.solana.buildSignAndSend(assignIx);
    const job = JobsClient.parseAssignInstruction(assignIx).accounts.job.address;
    // only the upgraded program stores the fee fraction on a job it creates
    if (!(await project.jobs.get(job, false)).feeFraction) context.skip();

    // The node empties and closes its NOS account: the extend has to create it to pay the node.
    const nodeNos = await node.nos.getATA(node.wallet!.address);
    await node.solana.buildSignAndSend([
      getTransferInstruction({
        source: nodeNos,
        destination: await project.nos.getATA(project.wallet!.address),
        authority: node.wallet!,
        amount: await tokens(nodeNos),
      }),
      getCloseAccountInstruction({
        account: nodeNos,
        destination: node.wallet!.address,
        owner: node.wallet!,
      }),
    ]);

    await new Promise((resolve) => setTimeout(resolve, 3000));
    const feeVaultBefore = await tokens(feeVault);
    const extendIxs = await project.jobs.extend({ job, timeout: EXTENSION });
    expect(extendIxs).toHaveLength(2);
    await project.solana.buildSignAndSend(extendIxs);

    const extended = await project.jobs.get(job, false);
    expect(extended.timePaid).toBeGreaterThan(0);
    expect(extended.timeout).toBe(JOB_TIMEOUT + EXTENSION);
    const payout = JOB_PRICE * BigInt(extended.timePaid);
    expect(await tokens(nodeNos)).toBe(payout);
    expect((await tokens(feeVault)) - feeVaultBefore).toBe(payout / BigInt(extended.feeFraction));

    await node.solana.buildSignAndSend(await node.jobs.rejectExtension({ job }));
    expect((await project.jobs.get(job, false)).extensionRejected).toBe(true);
    const rejected = project.jobs
      .extend({ job, timeout: EXTENSION })
      .then((instructions) => project.solana.buildSignAndSend(instructions));
    await expect(rejected).rejects.toThrow('Transaction simulation failed');
    expect((await project.jobs.get(job, false)).timeout).toBe(extended.timeout);

    await node.solana.buildSignAndSend(await node.jobs.finish({ job, ipfsResultsHash: IPFS_HASH }));
    await project.solana.buildSignAndSend(await project.jobs.closeMarket({ market }));
  }, 60_000);
});
