import { describe, it, expect, afterEach, vi } from 'vitest';
import * as programClient from '@nosana/jobs-program';

import { rejectExtension } from '../../../../../../src/services/programs/jobs/instructions/rejectExtension.js';
import { AddressFactory, MockClientFactory, sdkToProgramDeps } from '../../../../setup/index.js';

const JOB = AddressFactory.create(140);
const RUN = { address: AddressFactory.create(141), node: AddressFactory.create(142) };
const NODE_WALLET = { address: RUN.node };

function helperParamsFor(runs: (typeof RUN)[]) {
  const sdk = MockClientFactory.createBasic();
  return {
    deps: sdkToProgramDeps(sdk),
    client: programClient,
    getRuns: vi.fn(async () => runs),
    getRequiredWallet: () => NODE_WALLET,
    getStaticAccounts: async () => ({ jobsProgram: sdk.config.programs.jobsAddress }),
  } as unknown as Parameters<typeof rejectExtension>[1];
}

describe('rejectExtension instruction', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects the extensions of the job's run as the node", async () => {
    const spy = vi.spyOn(programClient, 'getRejectExtensionInstruction');

    await rejectExtension({ job: JOB }, helperParamsFor([RUN]));

    expect(spy.mock.calls[0][0]).toEqual({ job: JOB, run: RUN.address, authority: NODE_WALLET });
  });

  it('fails for a job without a run', async () => {
    await expect(rejectExtension({ job: JOB }, helperParamsFor([]))).rejects.toThrow(
      'Failed to create reject extension instruction: Cannot reject extension for a job with no active run'
    );
  });
});
