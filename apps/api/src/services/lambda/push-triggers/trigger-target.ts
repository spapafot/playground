import { AddPermissionCommand, RemovePermissionCommand } from '@aws-sdk/client-lambda';
import { toApiError } from '../../../emulator/errors.js';
import { lambdaStatementId } from '../../shared/lambda-permission.js';
import { getConfiguration, isAwsError } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { getPolicy } from '../permissions/permissions-service.js';

const NOT_FOUND_STATUS = 404;
const ACCOUNT_ARN_INDEX = 4;
const STATEMENT_ID_PREFIX = 'lambda-trigger';

/** A statement that lets one resource of a service invoke the function. */
export interface SourcePermission {
  statementId: string;
  /** The service, for example "s3.amazonaws.com". */
  principal: string;
  sourceArn: string;
}

/** The function a trigger invokes, with what its resource-based policy allows. */
export interface TriggerTarget {
  functionName: string;
  /** The version or alias the trigger invokes, or null for the function itself. */
  qualifier: string | null;
  /** The function ARN, with the version or alias when there is one. */
  functionArn: string;
  accountId: string;
  permissions: SourcePermission[];
}

/** The fields every push trigger has; each source adds its own settings. */
export interface TriggerFields<Source extends string> {
  /** "<source>:<what names the trigger in that service>", unique for one function. */
  id: string;
  source: Source;
  /** The resource the events come from, as the Triggers tab shows it. */
  sourceArn: string;
}

export async function getTriggerTarget(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
): Promise<TriggerTarget> {
  const [{ FunctionArn: functionArn = '' }, policy] = await Promise.all([
    getConfiguration(context, functionName, qualifier),
    getPolicy(context, functionName, qualifier),
  ]);
  const permissions = policy.statements.flatMap(({ sid, editable }) =>
    editable?.principalType === 'service' && editable.sourceArn
      ? [{ statementId: sid, principal: editable.principal, sourceArn: editable.sourceArn }]
      : [],
  );
  return {
    functionName,
    qualifier: qualifier ?? null,
    functionArn,
    accountId: functionArn.split(':')[ACCOUNT_ARN_INDEX] ?? '',
    permissions,
  };
}

/**
 * What names the function in another service (an API route, a rule target ID). A version gets a
 * name of its own, so its trigger does not replace the function's on the same API or rule.
 */
export function targetResourceName(target: TriggerTarget): string {
  return target.qualifier ? `${target.functionName}-${target.qualifier}` : target.functionName;
}

/** The distinct resources of a service that may invoke the function. */
export function permittedSources(target: TriggerTarget, principal: string): string[] {
  const sources = target.permissions
    .filter((permission) => permission.principal === principal)
    .map(({ sourceArn }) => sourceArn);
  return [...new Set(sources)];
}

/** The policy can outlive the bucket, topic or API it names, which is then no trigger. */
export async function emptyWhenMissing<Item>(items: Promise<Item[]>): Promise<Item[]> {
  try {
    return await items;
  } catch (error) {
    if (toApiError(error).status === NOT_FOUND_STATUS) return [];
    throw error;
  }
}

async function removeStatement(
  context: LambdaContext,
  target: TriggerTarget,
  statementId: string,
): Promise<void> {
  await context
    .lambda()
    .send(
      new RemovePermissionCommand({ FunctionName: target.functionArn, StatementId: statementId }),
    );
}

/**
 * Lets the source invoke the function and then connects it. Services check the permission when
 * they are connected (S3, CloudWatch Logs) or drop events without it, so it comes first; a
 * refused connection takes a new permission back.
 */
export async function connectWithPermission(
  context: LambdaContext,
  target: TriggerTarget,
  permission: { principal: string; sourceArn: string },
  connect: () => Promise<unknown>,
): Promise<void> {
  const statementId = lambdaStatementId(
    `${STATEMENT_ID_PREFIX}-${permission.principal}-${permission.sourceArn}`,
  );
  let isNew = true;
  try {
    await context.lambda().send(
      new AddPermissionCommand({
        FunctionName: target.functionArn,
        StatementId: statementId,
        Action: 'lambda:InvokeFunction',
        Principal: permission.principal,
        SourceArn: permission.sourceArn,
      }),
    );
  } catch (error) {
    // The ID names the source, so an existing statement already grants this
    if (!isAwsError(error, 'ResourceConflictException')) throw error;
    isNew = false;
  }
  try {
    await connect();
  } catch (error) {
    if (isNew) await removeStatement(context, target, statementId).catch(() => undefined);
    throw error;
  }
}

/** Removes the statements of one source, after its last trigger is gone. */
export async function revokePermissions(
  context: LambdaContext,
  target: TriggerTarget,
  matches: (permission: SourcePermission) => boolean,
): Promise<void> {
  for (const { statementId } of target.permissions.filter(matches)) {
    await removeStatement(context, target, statementId);
  }
}
