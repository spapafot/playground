import {
  type CloudWatchLogsClient,
  CreateLogGroupCommand,
  DeleteLogGroupCommand,
  paginateDescribeLogGroups,
} from '@aws-sdk/client-cloudwatch-logs';

const LOG_GROUP_ARN_PATTERN = /^arn:[^:]+:logs:[^:]*:[^:]*:log-group:([^:]+)/;

/** The name in "arn:aws:logs:<region>:<account>:log-group:<name>:*". */
export function logGroupNameOf(arn: string | undefined): string | null {
  return LOG_GROUP_ARN_PATTERN.exec(arn ?? '')?.[1] ?? null;
}

export async function listLogGroupNames(client: CloudWatchLogsClient): Promise<string[]> {
  const names: string[] = [];
  for await (const page of paginateDescribeLogGroups({ client }, {})) {
    names.push(...(page.logGroups ?? []).map(({ logGroupName }) => logGroupName ?? ''));
  }
  return names.sort((first, second) => first.localeCompare(second));
}

/**
 * Makes the log group unless it exists. Step Functions takes a log group that does not exist, and
 * then writes no log. Returns whether it was made here, so a refused save can delete it again.
 */
export async function ensureLogGroup(client: CloudWatchLogsClient, name: string): Promise<boolean> {
  try {
    await client.send(new CreateLogGroupCommand({ logGroupName: name }));
    return true;
  } catch (error) {
    if (error instanceof Error && error.name === 'ResourceAlreadyExistsException') return false;
    throw error;
  }
}

export async function deleteLogGroup(client: CloudWatchLogsClient, name: string): Promise<void> {
  await client.send(new DeleteLogGroupCommand({ logGroupName: name }));
}
