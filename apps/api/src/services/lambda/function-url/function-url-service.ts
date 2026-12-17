import {
  AddPermissionCommand,
  CreateFunctionUrlConfigCommand,
  DeleteFunctionUrlConfigCommand,
  type FunctionUrlConfig as LambdaFunctionUrlConfig,
  GetFunctionUrlConfigCommand,
  UpdateFunctionUrlConfigCommand,
} from '@aws-sdk/client-lambda';
import { apiError, getConfiguration, isAwsError, normalizeLambdaDate } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { getPolicy, removePermission } from '../permissions/permissions-service.js';

const FUNCTION_URL_PUBLIC_STATEMENT_ID = 'FunctionURLAllowPublicAccess';

export type FunctionUrlAuthType = 'NONE' | 'AWS_IAM';

export type FunctionUrlInvokeMode = 'BUFFERED' | 'RESPONSE_STREAM';

export interface FunctionUrlConfig {
  functionUrl: string;
  authType: string;
  invokeMode: string | null;
  creationTime: string | null;
  lastModifiedTime: string | null;
  cors: {
    allowOrigins: string[];
    allowMethods: string[];
    allowHeaders: string[];
    exposeHeaders: string[];
    allowCredentials: boolean;
    maxAge: number | null;
  } | null;
}

export interface FunctionUrlInput {
  authType: FunctionUrlAuthType;
  invokeMode?: FunctionUrlInvokeMode;
}

export function toFunctionUrlConfig(config: LambdaFunctionUrlConfig): FunctionUrlConfig {
  const cors = config.Cors;
  return {
    functionUrl: config.FunctionUrl ?? '',
    authType: config.AuthType ?? '',
    invokeMode: config.InvokeMode ?? null,
    creationTime: normalizeLambdaDate(config.CreationTime),
    lastModifiedTime: normalizeLambdaDate(config.LastModifiedTime),
    cors: cors
      ? {
          allowOrigins: cors.AllowOrigins ?? [],
          allowMethods: cors.AllowMethods ?? [],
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
 * Like the console, a URL without IAM auth also gets the resource-based policy statement
 * that lets anyone call it; the statement is removed again when IAM auth is chosen.
 */
async function syncPublicUrlPermission(
  context: LambdaContext,
  functionName: string,
  authType: FunctionUrlAuthType,
): Promise<void> {
  const { statements } = await getPolicy(context, functionName);
  const hasStatement = statements.some((item) => item.sid === FUNCTION_URL_PUBLIC_STATEMENT_ID);
  if (authType === 'NONE' && !hasStatement) {
    await context.lambda().send(
      new AddPermissionCommand({
        FunctionName: functionName,
        StatementId: FUNCTION_URL_PUBLIC_STATEMENT_ID,
        Action: 'lambda:InvokeFunctionUrl',
        Principal: '*',
        FunctionUrlAuthType: 'NONE',
      }),
    );
  }
  if (authType === 'AWS_IAM' && hasStatement) {
    await removePermission(context, functionName, FUNCTION_URL_PUBLIC_STATEMENT_ID);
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
  const { statements } = await getPolicy(context, functionName);
  if (statements.some((item) => item.sid === FUNCTION_URL_PUBLIC_STATEMENT_ID)) {
    await removePermission(context, functionName, FUNCTION_URL_PUBLIC_STATEMENT_ID);
  }
}
