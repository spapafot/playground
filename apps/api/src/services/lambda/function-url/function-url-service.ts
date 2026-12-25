import {
  AddPermissionCommand,
  type Cors,
  CreateFunctionUrlConfigCommand,
  DeleteFunctionUrlConfigCommand,
  type FunctionUrlConfig as LambdaFunctionUrlConfig,
  GetFunctionUrlConfigCommand,
  UpdateFunctionUrlConfigCommand,
} from '@aws-sdk/client-lambda';
import {
  applyListEdit,
  assertLoadedState,
  changedSinceOpenedError,
} from '../../shared/loaded-state.js';
import { getConfiguration, isAwsError, normalizeLambdaDate } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import type { z } from 'zod';
import { getPolicy, removePermission } from '../permissions/permissions-service.js';
import type { functionUrlCorsSchema, functionUrlUpdateSchema } from './function-url-schema.js';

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

export type FunctionUrlUpdate = z.infer<typeof functionUrlUpdateSchema>;
type LoadedCors = NonNullable<NonNullable<FunctionUrlUpdate['loaded']>['cors']>;

/** Lambda answers an empty object once CORS is turned off. */
function isCorsEnabled(cors: Cors | undefined): cors is Cors {
  return Object.values(cors ?? {}).some(
    (value) => value !== undefined && !(Array.isArray(value) && value.length === 0),
  );
}

const CORS_WILDCARD = '*';

/** Whether a chosen * would replace an entry that was added since the page showed the list. */
function replacesUnseenEntry(
  stored: string[] = [],
  opened: string[] = [],
  edited: string[] = [],
): boolean {
  return (
    edited.includes(CORS_WILDCARD) &&
    stored.some((entry) => entry !== CORS_WILDCARD && !opened.includes(entry))
  );
}

/**
 * Lambda replaces the CORS settings as one, so fields that are left out come from `current`. With
 * the lists that the page showed, an entry that was added or removed since then stays that way. A
 * chosen * stands alone for the origins and the methods, as it covers every other entry. In the
 * header lists it does not cover Authorization.
 */
function toLambdaCors(
  cors: Partial<FunctionUrlCors> | null,
  current: Cors = {},
  loaded?: LoadedCors | null,
): Cors {
  if (cors === null) return {};
  const mergeList = (stored: string[] | undefined, opened?: string[], edited?: string[]) =>
    edited && opened ? applyListEdit(stored ?? [], opened, edited) : (edited ?? stored);
  const mergeAllowList: typeof mergeList = (stored, opened, edited) =>
    opened && edited?.includes(CORS_WILDCARD) ? [CORS_WILDCARD] : mergeList(stored, opened, edited);
  return {
    AllowOrigins: mergeAllowList(current.AllowOrigins, loaded?.allowOrigins, cors.allowOrigins),
    AllowMethods: mergeAllowList(current.AllowMethods, loaded?.allowMethods, cors.allowMethods),
    AllowHeaders: mergeList(current.AllowHeaders, loaded?.allowHeaders, cors.allowHeaders),
    ExposeHeaders: mergeList(current.ExposeHeaders, loaded?.exposeHeaders, cors.exposeHeaders),
    // Null is a cleared maximum age
    MaxAge: cors.maxAge === undefined ? current.MaxAge : (cors.maxAge ?? undefined),
    AllowCredentials: cors.allowCredentials ?? current.AllowCredentials,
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

async function readFunctionUrlConfig(
  context: LambdaContext,
  functionName: string,
): Promise<LambdaFunctionUrlConfig> {
  return context.lambda().send(new GetFunctionUrlConfigCommand({ FunctionName: functionName }));
}

export async function getFunctionUrlConfig(
  context: LambdaContext,
  functionName: string,
): Promise<FunctionUrlConfig | null> {
  try {
    return toFunctionUrlConfig(await readFunctionUrlConfig(context, functionName));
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

/** Lambda refuses this for a function that already has a URL. */
export async function createFunctionUrlConfig(
  context: LambdaContext,
  functionName: string,
  input: FunctionUrlInput,
): Promise<FunctionUrlConfig> {
  await context.lambda().send(
    new CreateFunctionUrlConfigCommand({
      FunctionName: functionName,
      AuthType: input.authType,
      InvokeMode: input.invokeMode,
      Cors: input.cors === undefined ? undefined : toLambdaCors(input.cors),
    }),
  );
  await syncPublicUrlPermission(context, functionName, input.authType);
  return toFunctionUrlConfig(await readFunctionUrlConfig(context, functionName));
}

/**
 * Changes only the given settings, and refuses CORS settings when CORS was turned on or off since
 * the page opened, or when a chosen * would replace an entry that the page did not show. The
 * public statements follow a change of the auth type.
 */
export async function updateFunctionUrlConfig(
  context: LambdaContext,
  functionName: string,
  input: FunctionUrlUpdate,
): Promise<FunctionUrlConfig> {
  const current = await readFunctionUrlConfig(context, functionName);
  if (input.cors && input.loaded) {
    const subject = `The CORS settings of the function URL of ${functionName}`;
    const opened = input.loaded.cors;
    assertLoadedState(subject, opened !== null, isCorsEnabled(current.Cors));
    if (
      replacesUnseenEntry(
        current.Cors?.AllowOrigins,
        opened?.allowOrigins,
        input.cors.allowOrigins,
      ) ||
      replacesUnseenEntry(current.Cors?.AllowMethods, opened?.allowMethods, input.cors.allowMethods)
    ) {
      throw changedSinceOpenedError(subject);
    }
  }
  await context.lambda().send(
    new UpdateFunctionUrlConfigCommand({
      FunctionName: functionName,
      AuthType: input.authType,
      InvokeMode: input.invokeMode,
      Cors:
        input.cors === undefined
          ? undefined
          : toLambdaCors(input.cors, current.Cors, input.loaded?.cors),
    }),
  );
  if (input.authType) await syncPublicUrlPermission(context, functionName, input.authType);
  return toFunctionUrlConfig(await readFunctionUrlConfig(context, functionName));
}

export async function deleteFunctionUrlConfig(
  context: LambdaContext,
  functionName: string,
): Promise<void> {
  await context.lambda().send(new DeleteFunctionUrlConfigCommand({ FunctionName: functionName }));
  await syncPublicUrlPermission(context, functionName, 'AWS_IAM');
}
