import typia, { type IValidation } from "typia";
import { JobDefinition } from "./JobDefinition/index.js";
import type { GpuTeeConflict, UniqueById as OpsUniqueById } from "./JobDefinition/operations/index.js";

export * from "./Diagnostics/index.js"
export * from "./Flows/index.js"
export * from "./JobDefinition/index.js"
export * from "./Logs/index.js"

type JobDefinitionWithRule = Omit<JobDefinition, 'ops'> & {
  ops: JobDefinition['ops'] & OpsUniqueById & GpuTeeConflict;
};

const validateJobDefinitionSchema =
  typia.createValidateEquals<JobDefinitionWithRule>();

/** Validates a job definition's schema and cross-field volume/operation rules. */
export function validateJobDefinition(
  input: unknown,
): IValidation<JobDefinitionWithRule> {
  const result = validateJobDefinitionSchema(input);
  if (!result.success) return result;

  const conflict = findS3CreateVolumeConflict(result.data);
  if (!conflict) return result;

  return {
    success: false,
    data: input,
    errors: [conflict],
  };
}

function findS3CreateVolumeConflict(
  definition: JobDefinitionWithRule,
): IValidation.IError | undefined {
  const volumes = definition.volumes;
  if (!volumes) return undefined;

  for (const [index, op] of definition.ops.entries()) {
    if (op?.type !== "container/create-volume" || !("name" in op.args)) continue;
    const name = op.args.name;
    const volumeDef = (volumes as Record<string, { type?: string } | undefined>)[name];
    if (volumeDef?.type === "s3") {
      return {
        path: `$input.ops[${index}].args.name`,
        expected: `local volume name (cannot target S3 volume "${name}")`,
        value: name,
      };
    }
  }
  return undefined;
}
