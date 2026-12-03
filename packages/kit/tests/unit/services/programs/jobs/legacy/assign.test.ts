import { describe, it, expect } from 'vitest';
import { parseAssignInstruction } from '@nosana/jobs-program-legacy';

import { legacyAssign } from '../../../../../../src/services/programs/jobs/legacy/assign.js';
import { WALLET, MARKET, REWARDS, RUN, IPFS_HASH, helperParams, addressesOf } from './fixtures.js';

describe('legacy assign', () => {
  it('takes the rewards accounts and the node', async () => {
    const instruction = await legacyAssign(
      { market: MARKET, timeout: 60, ipfsHash: IPFS_HASH, node: RUN.node },
      helperParams()
    );

    expect(addressesOf(parseAssignInstruction(instruction))).toMatchObject({
      node: RUN.node,
      payer: WALLET.address,
      authority: WALLET.address,
      ...REWARDS,
    });
  });
});
