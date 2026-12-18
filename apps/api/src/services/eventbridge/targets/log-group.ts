import { CreateLogGroupCommand } from '@aws-sdk/client-cloudwatch-logs';
import type { EventBridgeContext } from '../eventbridge-context.js';

const LOG_GROUP_EXISTS = 'ResourceAlreadyExistsException';
const LOG_GROUP_ARN_PART = ':log-group:';

/** The group an ARN names, without the ":*" that some services add. Null for other ARNs. */
export function logGroupNameFromArn(arn: string | undefined): string | null {
  return arn?.split(LOG_GROUP_ARN_PART)[1]?.replace(/:\*$/, '') ?? null;
}

export async function logGroupArn(
  context: EventBridgeContext,
  logGroupName: string,
): Promise<string> {
  const accountId = await context.getAccountId();
  return `arn:aws:logs:${context.region}:${accountId}${LOG_GROUP_ARN_PART}${logGroupName}`;
}

/** EventBridge writes only to a group that exists, so the group is created when it is missing. */
export async function ensureLogGroup(
  context: EventBridgeContext,
  logGroupName: string,
): Promise<void> {
  try {
    await context.logs().send(new CreateLogGroupCommand({ logGroupName }));
  } catch (error) {
    if (!(error instanceof Error && error.name === LOG_GROUP_EXISTS)) throw error;
  }
}
