import {
  DeleteFunctionCommand,
  GetFunctionUrlConfigCommand,
  UpdateFunctionConfigurationCommand,
  paginateListFunctions,
} from '@aws-sdk/client-lambda';
import {
  getConfiguration,
  isAwsError,
  LATEST_VERSION,
  waitUntilDeleted,
  waitUntilReady,
} from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { grantVpcAccess } from '../role-permissions.js';
import {
  type FunctionDetail,
  type FunctionSummary,
  toFunctionConfiguration,
  toFunctionSummary,
} from './function-mappers.js';
import {
  assertLoadedSettings,
  type SettingsUpdateInput,
  toUpdateParameters,
} from './settings-update.js';

/** DeleteFunction's answer when the function is still being deleted. */
const HTTP_ACCEPTED = 202;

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

export async function deleteFunction(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
): Promise<void> {
  const { $metadata: metadata } = await context
    .lambda()
    .send(new DeleteFunctionCommand({ FunctionName: functionName, Qualifier: qualifier }));
  if (metadata?.httpStatusCode === HTTP_ACCEPTED) {
    await waitUntilDeleted(context, functionName, qualifier);
  }
}

export async function updateConfiguration(
  context: LambdaContext,
  functionName: string,
  input: SettingsUpdateInput,
): Promise<FunctionDetail> {
  const current = await waitUntilReady(context, functionName);
  assertLoadedSettings(functionName, input.loaded, current);
  // Lambda refuses a VPC unless the role may manage network interfaces, so add that first
  if (input.vpc) await grantVpcAccess(context, functionName);
  await context.lambda().send(
    new UpdateFunctionConfigurationCommand({
      FunctionName: functionName,
      ...toUpdateParameters(input, current),
    }),
  );
  await waitUntilReady(context, functionName);
  return getFunction(context, functionName);
}
