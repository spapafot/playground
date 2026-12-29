import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { SFNClient } from '@aws-sdk/client-sfn';

export interface StepFunctionsContext {
  sfn: () => SFNClient;
  iam: () => IAMClient;
  logs: () => CloudWatchLogsClient;
  cloudwatch: () => CloudWatchClient;
  getAccountId: () => Promise<string>;
  region: string;
}

const HTTP_CONFLICT = 409;

export function toIso(date: Date | undefined): string | null {
  return date?.toISOString() ?? null;
}

/** The part of an ARN after its last colon: a name, a version number or an alias. */
export function lastArnPart(arn: string): string {
  return arn.slice(arn.lastIndexOf(':') + 1);
}

/** The version number or alias of a qualified state machine ARN, null for an unqualified one. */
export function qualifierOf(arn: string | undefined): string | null {
  // arn:aws:states:<region>:<account>:stateMachine:<name>:<qualifier>
  return arn?.split(':')[7] ?? null;
}

async function statesArn(context: StepFunctionsContext, resource: string): Promise<string> {
  return `arn:aws:states:${context.region}:${await context.getAccountId()}:${resource}`;
}

/** The ARN of a state machine, or of its version or alias. */
export function stateMachineArn(
  context: StepFunctionsContext,
  name: string,
  qualifier?: string,
): Promise<string> {
  return statesArn(context, `stateMachine:${name}${qualifier ? `:${qualifier}` : ''}`);
}

export function executionArn(
  context: StepFunctionsContext,
  stateMachineName: string,
  executionName: string,
): Promise<string> {
  return statesArn(context, `execution:${stateMachineName}:${executionName}`);
}

/** An error that Step Functions does not make itself, for a request that has no effect. */
export function conflictError(name: string, message: string): Error {
  return Object.assign(new Error(message), {
    name,
    $metadata: { httpStatusCode: HTTP_CONFLICT },
  });
}

/** The answer of `read`, or null when the resource was deleted after it was listed. */
export async function unlessGone<Result>(read: () => Promise<Result>): Promise<Result | null> {
  try {
    return await read();
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (name.endsWith('DoesNotExist') || name === 'ResourceNotFound') return null;
    throw error;
  }
}
