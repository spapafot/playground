import {
  CreateFunctionCommand,
  DeleteFunctionCommand,
  GetFunctionUrlConfigCommand,
  UpdateFunctionConfigurationCommand,
  paginateListFunctions,
} from '@aws-sdk/client-lambda';
import { buildArchive } from '../code/code-archive.js';
import {
  apiError,
  getConfiguration,
  isAwsError,
  LATEST_VERSION,
  waitUntilReady,
} from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { type SupportedRuntime, starterCodeFor } from './default-code.js';
import {
  createBasicExecutionRole,
  deleteBasicExecutionRole,
} from '../execution-role/basic-execution-role.js';
import {
  type FunctionDetail,
  type FunctionSummary,
  toFunctionConfiguration,
  toFunctionSummary,
} from './function-mappers.js';
import { type FunctionSettingsInput, toSettingsParameters } from './function-settings.js';

export type Architecture = 'x86_64' | 'arm64';

export type ExecutionRoleInput = { type: 'create' } | { type: 'existing'; roleArn: string };

export interface CreateFunctionInput {
  functionName: string;
  runtime: SupportedRuntime;
  architecture: Architecture;
  executionRole: ExecutionRoleInput;
}

async function getFunctionUrl(
  context: LambdaContext,
  functionName: string,
): Promise<string | null> {
  try {
    const config = await context
      .lambda()
      .send(new GetFunctionUrlConfigCommand({ FunctionName: functionName }));
    return config.FunctionUrl ?? null;
  } catch (error) {
    if (isAwsError(error, 'ResourceNotFoundException')) return null;
    throw error;
  }
}

async function functionExists(context: LambdaContext, functionName: string): Promise<boolean> {
  try {
    await getConfiguration(context, functionName);
    return true;
  } catch (error) {
    if (isAwsError(error, 'ResourceNotFoundException')) return false;
    throw error;
  }
}

export async function listFunctions(context: LambdaContext): Promise<FunctionSummary[]> {
  const functions: FunctionSummary[] = [];
  for await (const page of paginateListFunctions({ client: context.lambda() }, {})) {
    functions.push(...(page.Functions ?? []).map(toFunctionSummary));
  }
  return functions;
}

export async function countFunctions(context: LambdaContext): Promise<number> {
  return (await listFunctions(context)).length;
}

export async function getFunction(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
): Promise<FunctionDetail> {
  const configuration = await getConfiguration(context, functionName, qualifier);
  const isPublishedVersion = qualifier !== undefined && qualifier !== LATEST_VERSION;
  return {
    ...toFunctionConfiguration(configuration),
    functionUrl: isPublishedVersion ? null : await getFunctionUrl(context, functionName),
  };
}

export async function createFunction(
  context: LambdaContext,
  input: CreateFunctionInput,
): Promise<FunctionDetail> {
  // Checked first so a taken name does not leave a new role behind
  if (await functionExists(context, input.functionName)) {
    throw apiError(
      'ResourceConflictException',
      409,
      `A function named ${input.functionName} already exists.`,
    );
  }
  const createdRole =
    input.executionRole.type === 'create'
      ? await createBasicExecutionRole(context.iam(), context.region, input.functionName)
      : undefined;
  const roleArn =
    input.executionRole.type === 'existing' ? input.executionRole.roleArn : createdRole?.roleArn;
  const starter = starterCodeFor(input.runtime);

  try {
    await context.lambda().send(
      new CreateFunctionCommand({
        FunctionName: input.functionName,
        Runtime: input.runtime,
        Role: roleArn,
        Handler: starter.handler,
        Architectures: [input.architecture],
        Code: { ZipFile: buildArchive(starter.files) },
        PackageType: 'Zip',
      }),
    );
  } catch (error) {
    if (createdRole) {
      await deleteBasicExecutionRole(context.iam(), createdRole).catch(() => undefined);
    }
    throw error;
  }
  await waitUntilReady(context, input.functionName);
  return getFunction(context, input.functionName);
}

export async function deleteFunction(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
): Promise<void> {
  await context
    .lambda()
    .send(new DeleteFunctionCommand({ FunctionName: functionName, Qualifier: qualifier }));
}

export async function updateConfiguration(
  context: LambdaContext,
  functionName: string,
  input: FunctionSettingsInput,
): Promise<FunctionDetail> {
  await waitUntilReady(context, functionName);
  await context.lambda().send(
    new UpdateFunctionConfigurationCommand({
      FunctionName: functionName,
      ...toSettingsParameters(input),
    }),
  );
  await waitUntilReady(context, functionName);
  return getFunction(context, functionName);
}
