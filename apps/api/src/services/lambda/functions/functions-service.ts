import {
  CreateFunctionCommand,
  DeleteFunctionCommand,
  type FunctionConfiguration as LambdaFunctionConfiguration,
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
  normalizeLambdaDate,
  waitUntilReady,
} from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { type SupportedRuntime, starterCodeFor } from './default-code.js';
import { createBasicExecutionRole, deleteBasicExecutionRole } from './execution-role.js';

const LOG_GROUP_PREFIX = '/aws/lambda/';

export type Architecture = 'x86_64' | 'arm64';

export interface FunctionSummary {
  functionName: string;
  functionArn: string;
  /** Null for container image functions. */
  runtime: string | null;
  description: string;
  packageType: string;
  /** ISO 8601. */
  lastModified: string | null;
  handler: string | null;
  architectures: string[];
  memorySize: number;
  timeout: number;
  codeSize: number;
  role: string;
}

export interface FunctionConfiguration extends FunctionSummary {
  /** "$LATEST" or a published version number. */
  version: string;
  codeSha256: string;
  ephemeralStorageSize: number;
  environment: Record<string, string>;
  state: string | null;
  stateReason: string | null;
  lastUpdateStatus: string | null;
  lastUpdateStatusReason: string | null;
  revisionId: string | null;
  logGroup: string;
  logFormat: string | null;
  snapStart: string | null;
}

export interface FunctionDetail extends FunctionConfiguration {
  /** Null when the function has no URL, and for published versions. */
  functionUrl: string | null;
}

export type ExecutionRoleInput = { type: 'create' } | { type: 'existing'; roleArn: string };

export interface CreateFunctionInput {
  functionName: string;
  runtime: SupportedRuntime;
  architecture: Architecture;
  executionRole: ExecutionRoleInput;
}

export interface UpdateConfigurationInput {
  description?: string;
  memorySize?: number;
  timeout?: number;
  ephemeralStorageSize?: number;
  role?: string;
  environment?: Record<string, string>;
  runtime?: SupportedRuntime;
  handler?: string;
}

export function toFunctionSummary(configuration: LambdaFunctionConfiguration): FunctionSummary {
  return {
    functionName: configuration.FunctionName ?? '',
    functionArn: configuration.FunctionArn ?? '',
    runtime: configuration.Runtime ?? null,
    description: configuration.Description ?? '',
    packageType: configuration.PackageType ?? 'Zip',
    lastModified: normalizeLambdaDate(configuration.LastModified),
    handler: configuration.Handler ?? null,
    architectures: configuration.Architectures ?? [],
    memorySize: configuration.MemorySize ?? 0,
    timeout: configuration.Timeout ?? 0,
    codeSize: configuration.CodeSize ?? 0,
    role: configuration.Role ?? '',
  };
}

export function toFunctionConfiguration(
  configuration: LambdaFunctionConfiguration,
): FunctionConfiguration {
  const summary = toFunctionSummary(configuration);
  return {
    ...summary,
    version: configuration.Version ?? LATEST_VERSION,
    codeSha256: configuration.CodeSha256 ?? '',
    ephemeralStorageSize: configuration.EphemeralStorage?.Size ?? 0,
    environment: configuration.Environment?.Variables ?? {},
    state: configuration.State ?? null,
    stateReason: configuration.StateReason ?? null,
    lastUpdateStatus: configuration.LastUpdateStatus ?? null,
    lastUpdateStatusReason: configuration.LastUpdateStatusReason ?? null,
    revisionId: configuration.RevisionId ?? null,
    logGroup: configuration.LoggingConfig?.LogGroup ?? `${LOG_GROUP_PREFIX}${summary.functionName}`,
    logFormat: configuration.LoggingConfig?.LogFormat ?? null,
    snapStart: configuration.SnapStart?.ApplyOn ?? null,
  };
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
  input: UpdateConfigurationInput,
): Promise<FunctionDetail> {
  await waitUntilReady(context, functionName);
  await context.lambda().send(
    new UpdateFunctionConfigurationCommand({
      FunctionName: functionName,
      Description: input.description,
      MemorySize: input.memorySize,
      Timeout: input.timeout,
      EphemeralStorage:
        input.ephemeralStorageSize === undefined ? undefined : { Size: input.ephemeralStorageSize },
      Role: input.role,
      Environment: input.environment === undefined ? undefined : { Variables: input.environment },
      Runtime: input.runtime,
      Handler: input.handler,
    }),
  );
  await waitUntilReady(context, functionName);
  return getFunction(context, functionName);
}
