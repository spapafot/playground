import { CreateFunctionCommand } from '@aws-sdk/client-lambda';
import { buildArchive } from '../code/code-archive.js';
import {
  type CreatedExecutionRole,
  createBasicExecutionRole,
  deleteBasicExecutionRole,
} from '../execution-role/basic-execution-role.js';
import { createFunctionUrlConfig } from '../function-url/function-url-service.js';
import { apiError, getConfiguration, isAwsError, waitUntilReady } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { DURABLE_EXECUTION_GRANT, grantToRole, VPC_ACCESS_GRANT } from '../role-permissions.js';
import { blueprintCode, findBlueprint } from './blueprints.js';
import type { CreateFunctionInput } from './create-function-schema.js';
import { DURABLE_STARTER, type StarterCode, starterCodeFor } from './default-code.js';
import type { FunctionDetail } from './function-mappers.js';
import { toSettingsParameters } from './function-settings.js';
import { getFunction } from './functions-service.js';

/** Functions on a capacity provider need at least this much memory. */
const MANAGED_INSTANCES_MEMORY_MB = 2048;

async function functionExists(context: LambdaContext, functionName: string): Promise<boolean> {
  try {
    await getConfiguration(context, functionName);
    return true;
  } catch (error) {
    if (isAwsError(error, 'ResourceNotFoundException')) return false;
    throw error;
  }
}

function chooseStarter(input: CreateFunctionInput): StarterCode {
  const blueprint = input.blueprintId ? findBlueprint(input.blueprintId) : undefined;
  if (blueprint) return blueprintCode(blueprint, input.runtime);
  return input.durable ? DURABLE_STARTER : starterCodeFor(input.runtime);
}

/** What the chosen settings need beside the logs, for a new role. */
async function grantForSettings(
  context: LambdaContext,
  role: CreatedExecutionRole,
  input: CreateFunctionInput,
): Promise<void> {
  const blueprint = input.blueprintId ? findBlueprint(input.blueprintId) : undefined;
  const grants = [
    ...(blueprint?.grants ?? []),
    ...(input.vpc ? [VPC_ACCESS_GRANT] : []),
    ...(input.durable ? [DURABLE_EXECUTION_GRANT] : []),
  ];
  for (const grant of grants) await grantToRole(context, role.roleArn, grant);
}

async function sendCreate(
  context: LambdaContext,
  input: CreateFunctionInput,
  roleArn: string,
): Promise<void> {
  const starter = chooseStarter(input);
  const { capacityProviderArn } = input;
  await context.lambda().send(
    new CreateFunctionCommand({
      ...toSettingsParameters({
        runtime: input.runtime,
        handler: starter.handler,
        vpc: input.vpc,
        durable: input.durable,
        memorySize: capacityProviderArn ? MANAGED_INSTANCES_MEMORY_MB : undefined,
      }),
      FunctionName: input.functionName,
      Role: roleArn,
      Architectures: [input.architecture],
      Code: { ZipFile: buildArchive(starter.files), SourceKMSKeyArn: input.sourceKmsKeyArn },
      PackageType: 'Zip',
      Tags: input.tags,
      CodeSigningConfigArn: input.codeSigningConfigArn,
      TenancyConfig: input.isTenantIsolated ? { TenantIsolationMode: 'PER_TENANT' } : undefined,
      CapacityProviderConfig: capacityProviderArn
        ? {
            LambdaManagedInstancesCapacityProviderConfig: {
              CapacityProviderArn: capacityProviderArn,
            },
          }
        : undefined,
    }),
  );
}

async function createWithRole(context: LambdaContext, input: CreateFunctionInput): Promise<void> {
  const { executionRole, functionName } = input;
  if (executionRole.type === 'existing') {
    await sendCreate(context, input, executionRole.roleArn);
    return;
  }
  const role = await createBasicExecutionRole(context.iam(), context.region, functionName);
  try {
    await grantForSettings(context, role, input);
    await sendCreate(context, input, role.roleArn);
  } catch (error) {
    await deleteBasicExecutionRole(context.iam(), role).catch(() => undefined);
    throw error;
  }
}

export async function createFunction(
  context: LambdaContext,
  input: CreateFunctionInput,
): Promise<FunctionDetail> {
  const { functionName } = input;
  // Checked first so a taken name does not leave a new role behind
  if (await functionExists(context, functionName)) {
    throw apiError(
      'ResourceConflictException',
      409,
      `A function named ${functionName} already exists.`,
    );
  }
  await createWithRole(context, input);
  await waitUntilReady(context, functionName);
  if (input.functionUrl) await createFunctionUrlConfig(context, functionName, input.functionUrl);
  return getFunction(context, functionName);
}
