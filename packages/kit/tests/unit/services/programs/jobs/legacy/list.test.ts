import { describe, it, expect } from 'vitest';
import { parseListInstruction } from '@nosana/jobs-program-legacy';

import { legacyList } from '../../../../../../src/services/programs/jobs/legacy/list.js';
import {
  WALLET,
  PAYER,
  MARKET,
  VAULT,
  REWARDS,
  IPFS_HASH,
  nosAccountOf,
  helperParams,
  addressesOf,
} from './fixtures.js';

describe('legacy list', () => {
  it('takes the rewards accounts, with the NOS payer paying', async () => {
    const instruction = await legacyList(
      { market: MARKET, timeout: 60, ipfsHash: IPFS_HASH, payer: PAYER as never },
      helperParams()
    );

    expect(addressesOf(parseListInstruction(instruction))).toMatchObject({
      market: MARKET,
      vault: VAULT,
      user: nosAccountOf(PAYER.address),
      payer: PAYER.address,
      authority: WALLET.address,
      ...REWARDS,
    });
  });
});
