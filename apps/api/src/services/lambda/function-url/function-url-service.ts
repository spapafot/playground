import {
  AddPermissionCommand,
  type Cors,
  CreateFunctionUrlConfigCommand,
  DeleteFunctionUrlConfigCommand,
  type FunctionUrlConfig as LambdaFunctionUrlConfig,
  GetFunctionUrlConfigCommand,
  UpdateFunctionUrlConfigCommand,
} from '@aws-sdk/client-lambda';
import { apiError, getConfiguration, isAwsError, normalizeLambdaDate } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import type { z } from 'zod';
import { getPolicy, removePermission } from '../permissions/permissions-service.js';
import type { functionUrlCorsSchema } from './function-url-schema.js';

/**
 * A public URL needs both statements, as in the console: one for the URL and one for the
 * invocation it makes.
 */
const PUBLIC_URL_STATEMENTS = [
  {
    StatementId: 'FunctionURLAllowPublicAccess',
    Action: 'lambda:InvokeFunctionUrl',
    FunctionUrlAuthType: 'NONE',
  },
  {
    StatementId: 'FunctionURLAllowInvokeAction',
    Action: 'lambda:InvokeFunction',
    InvokedViaFunctionUrl: true,
  },
] as const;

export type FunctionUrlAuthType = 'NONE' | 'AWS_IAM';

export type FunctionUrlInvokeMode = 'BUFFERED' | 'RESPONSE_STREAM';

export interface FunctionUrlConfig {
  functionUrl: string;
  authType: string;
  invokeMode: string | null;
  creationTime: string | null;
  lastModifiedTime: string | null;
  cors: FunctionUrlCors | null;
}

export type FunctionUrlCors = z.infer<typeof functionUrlCorsSchema>;

export interface FunctionUrlInput {
  authType: FunctionUrlAuthType;
  invokeMode?: FunctionUrlInvokeMode;
  cors?: FunctionUrlCors | null;
}

/** Lambda answers an empty object once CORS is turned off. */
function isCorsEnabled(cors: Cors | undefined): cors is Cors {
  return Object.values(cors ?? {}).some(
    (value) => value !== undefined && !(Array.isArray(value) && value.length === 0),
  );
}

function toLambdaCors(cors: FunctionUrlCors | null | undefined): Cors | undefined {
  if (cors === undefined) return undefined;
  if (cors === null) return {};
  return {
    AllowOrigins: cors.allowOrigins,
    AllowMethods: cors.allowMethods,
    AllowHeaders: cors.allowHeaders,
    ExposeHeaders: cors.exposeHeaders,
    MaxAge: cors.maxAge ?? undefined,
    AllowCredentials: cors.allowCredentials,
  };
}

export function toFunctionUrlConfig(config: LambdaFunctionUrlConfig): FunctionUrlConfig {
  const cors = config.Cors;
  return {
    functionUrl: config.FunctionUrl ?? '',
    authType: config.AuthType ?? '',
    invokeMode: config.InvokeMode ?? null,
    creationTime: normalizeLambdaDate(config.CreationTime),
    lastModifiedTime: normalizeLambdaDate(config.LastModifiedTime),
    cors: isCorsEnabled(cors)
      ? {
          allowOrigins: cors.AllowOrigins ?? [],
          allowMethods: (cors.AllowMethods ?? []) as FunctionUrlCors['allowMethods'],
          allowHeaders: cors.AllowHeaders ?? [],
          exposeHeaders: cors.ExposeHeaders ?? [],
          allowCredentials: cors.AllowCredentials ?? false,
          maxAge: cors.MaxAge ?? null,
        }
      : null,
  };
}

export async function getFunctionUrlConfig(
  context: LambdaContext,
  functionName: string,
): Promise<FunctionUrlConfig | null> {
  try {
    const config = await context
      .lambda()
      .send(new GetFunctionUrlConfigCommand({ FunctionName: functionName }));
    return toFunctionUrlConfig(config);
  } catch (error) {
    if (!isAwsError(error, 'ResourceNotFoundException')) throw error;
    await getConfiguration(context, functionName);
    return null;
  }
}

/**
 * Like the console, a URL without IAM auth also gets the resource-based policy statements
 * that let anyone call it; they are removed again when IAM auth is chosen.
 */
async function syncPublicUrlPermission(
  context: LambdaContext,
  functionName: string,
  authType: FunctionUrlAuthType,
): Promise<void> {
  const { statements } = await getPolicy(context, functionName);
  const existing = new Set(statements.map(({ sid }) => sid));
  for (const statement of PUBLIC_URL_STATEMENTS) {
    const hasStatement = existing.has(statement.StatementId);
    if (authType === 'NONE' && !hasStatement) {
      await context
        .lambda()
        .send(
          new AddPermissionCommand({ FunctionName: functionName, Principal: '*', ...statement }),
        );
    }
    if (authType === 'AWS_IAM' && hasStatement) {
      await removePermission(context, functionName, statement.StatementId);
    }
  }
}

export async function putFunctionUrlConfig(
  context: LambdaContext,
  functionName: string,
  input: FunctionUrlInput,
): Promise<FunctionUrlConfig> {
  const existing = await getFunctionUrlConfig(context, functionName);
  const settings = {
    FunctionName: functionName,
    AuthType: input.authType,
    InvokeMode: input.invokeMode,
    Cors: toLambdaCors(input.cors),
  };
  if (existing) {
    await context.lambda().send(new UpdateFunctionUrlConfigCommand(settings));
  } else {
    await context.lambda().send(new CreateFunctionUrlConfigCommand(settings));
  }
  await syncPublicUrlPermission(context, functionName, input.authType);
  const saved = await getFunctionUrlConfig(context, functionName);
  if (!saved) throw apiError('ResourceNotFoundException', 404, 'The function URL is missing.');
  return saved;
}

export async function deleteFunctionUrlConfig(
  context: LambdaContext,
  functionName: string,
): Promise<void> {
  await context.lambda().send(new DeleteFunctionUrlConfigCommand({ FunctionName: functionName }));
  await syncPublicUrlPermission(context, functionName, 'AWS_IAM');
}
