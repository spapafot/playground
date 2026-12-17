import {
  DeleteSubscriptionFilterCommand,
  DescribeSubscriptionFiltersCommand,
  PutSubscriptionFilterCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { z } from 'zod';
import { apiError } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  connectWithPermission,
  emptyWhenMissing,
  permittedSources,
  revokePermissions,
  type TriggerFields,
  type TriggerTarget,
} from './trigger-target.js';

const PRINCIPAL = 'logs.amazonaws.com';
const LOG_GROUP_NAME_PATTERN = /^[.\-_/#A-Za-z0-9]{1,512}$/;
const FILTER_NAME_PATTERN = /^[^:*]{1,512}$/;
const MAX_PATTERN_LENGTH = 1024;
/** arn:aws:logs:<region>:<account>:log-group:<name>:* */
const LOG_GROUP_ARN_PATTERN = /:log-group:(.+?)(?::\*)?$/;

export const logsTriggerSchema = z.object({
  source: z.literal('logs'),
  logGroupName: z.string().regex(LOG_GROUP_NAME_PATTERN),
  filterName: z.string().regex(FILTER_NAME_PATTERN),
  filterPattern: z.string().max(MAX_PATTERN_LENGTH),
});

export interface LogsTrigger extends TriggerFields<'logs'> {
  logGroupName: string;
  filterName: string;
  filterPattern: string;
}

async function listLogGroupTriggers(
  context: LambdaContext,
  target: TriggerTarget,
  sourceArn: string,
): Promise<LogsTrigger[]> {
  const logGroupName = LOG_GROUP_ARN_PATTERN.exec(sourceArn)?.[1];
  // A statement may cover many log groups with a wildcard, which names none to look up
  if (!logGroupName || logGroupName.includes('*')) return [];
  const { subscriptionFilters = [] } = await context
    .logs()
    .send(new DescribeSubscriptionFiltersCommand({ logGroupName }));
  return subscriptionFilters
    .filter(({ destinationArn }) => destinationArn === target.functionArn)
    .map(({ filterName = '', filterPattern = '' }) => ({
      id: `logs:${logGroupName}:${filterName}`,
      source: 'logs',
      sourceArn,
      logGroupName,
      filterName,
      filterPattern,
    }));
}

export async function listLogsTriggers(
  context: LambdaContext,
  target: TriggerTarget,
): Promise<LogsTrigger[]> {
  const triggers = await Promise.all(
    permittedSources(target, PRINCIPAL).map((sourceArn) =>
      emptyWhenMissing(listLogGroupTriggers(context, target, sourceArn)),
    ),
  );
  return triggers.flat();
}

export async function createLogsTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  { logGroupName, filterName, filterPattern }: z.infer<typeof logsTriggerSchema>,
): Promise<void> {
  if (logGroupName === `/aws/lambda/${target.functionName}`) {
    throw apiError(
      'RecursiveTrigger',
      400,
      'The function writes to this log group, so it would invoke itself without end. Choose another log group.',
    );
  }
  const sourceArn = `arn:aws:logs:${context.region}:${target.accountId}:log-group:${logGroupName}:*`;
  await connectWithPermission(context, target, { principal: PRINCIPAL, sourceArn }, () =>
    context.logs().send(
      new PutSubscriptionFilterCommand({
        logGroupName,
        filterName,
        filterPattern,
        destinationArn: target.functionArn,
      }),
    ),
  );
}

export async function removeLogsTrigger(
  context: LambdaContext,
  target: TriggerTarget,
  { logGroupName, filterName, sourceArn }: LogsTrigger,
): Promise<void> {
  await context.logs().send(new DeleteSubscriptionFilterCommand({ logGroupName, filterName }));
  const remaining = await listLogGroupTriggers(context, target, sourceArn);
  if (remaining.length > 0) return;
  await revokePermissions(
    context,
    target,
    (permission) => permission.principal === PRINCIPAL && permission.sourceArn === sourceArn,
  );
}
