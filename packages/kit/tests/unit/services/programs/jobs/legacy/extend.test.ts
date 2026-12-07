import { describe, it, expect } from 'vitest';
import { parseExtendInstruction } from '@nosana/jobs-program/legacy';

import { legacyExtend } from '../../../../../../src/services/programs/jobs/legacy/extend.js';
import { AddressFactory } from '../../../../setup/index.js';
import { MARKET, VAULT, REWARDS, helperParams, addressesOf } from './fixtures.js';

describe('legacy extend', () => {
  it('takes the rewards accounts and adds the time to the timeout', async () => {
    const [instruction] = await legacyExtend(
      { job: AddressFactory.create(173), timeout: 30 },
      helperParams()
    );

    const parsed = parseExtendInstruction(instruction);
    expect(addressesOf(parsed)).toMatchObject({ market: MARKET, vault: VAULT, ...REWARDS });
    expect(parsed.data.timeout).toBe(130n);
  });

  it('refuses a queued job, which has no run', async () => {
    await expect(
      legacyExtend({ job: AddressFactory.create(173), timeout: 30 }, helperParams([]))
    ).rejects.toThrow('only a running job can be extended');
  });
});
