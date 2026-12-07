# Legacy jobs program

Support for the jobs program release that came before the network fee was charged per period of
run time. It stays here only while that release is still deployed somewhere, so the kit keeps
working across the upgrade, and a rollback of it, without a coordinated release.

Only the instructions whose accounts changed have a legacy twin: `list`, `assign` and `extend`.
Every other instruction is built the same way for both releases.

- `releasedBuilders.ts` gives `JobsProgram` its `list`, `assign` and `extend`, each building for
  the deployed release.
- `deployedRelease.ts` tracks which release the program runs. Each build is simulated for the
  release seen last, starting with legacy; when the program rejects it and accepts the other
  release's build, the client switches to that release, in either direction.
- `list.ts`, `assign.ts` and `extend.ts` build the legacy twins with the legacy client,
  `@nosana/jobs-program/legacy`, generated from `idl/nosana_jobs_legacy.json`.
- `decode.ts` labels a legacy instruction with the legacy program's account names.

On the legacy program, `rejectExtension` does not exist and `extend` does not pay out a period.

## Removing it

Once the legacy program is deployed nowhere:

1. Delete this folder and `packages/kit/tests/unit/services/programs/jobs/legacy/`.
2. Delete `packages/generated_clients/jobs/src/legacy/`, `idl/nosana_jobs_legacy.json` and
   `scripts/utils/generate-legacy-jobs-client.ts`, with its call in `scripts/generate-clients.ts`.
3. Remove the `"./legacy"` export from `packages/generated_clients/jobs/package.json` and update
   `packages/generated_clients/jobs/README.md`.
4. In `JobsProgram.ts`, make `list`, `assign` and `extend` call `Instructions.list`,
   `Instructions.assign` and `Instructions.extend` instead of `released`, and drop
   `createReleasedBuilders`.
5. In `../releaseInstructions.ts`, narrow `JobsListInstruction`, `JobsAssignInstruction` and
   `JobsExtendInstructions` to the current instructions and drop the `Legacy*Instruction` exports.
6. In `../decode.ts`, drop the `parseLegacyJobsInstruction` fallback.
7. The rewards accounts in `utils/getStaticAccounts.ts` are then used by nothing: drop them.
