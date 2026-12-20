import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import {
  type CloudWatchLogsClient,
  type LogGroup,
  paginateDescribeLogGroups,
} from '@aws-sdk/client-cloudwatch-logs';
import { notFoundError } from '../cloudwatch-errors.js';
import type { EC2Client } from '@aws-sdk/client-ec2';
import type { IAMClient } from '@aws-sdk/client-iam';
import type { LambdaClient } from '@aws-sdk/client-lambda';

/** The clients the log group settings use; each is created on first use. */
export interface LogSettingsClients {
  logs: () => CloudWatchLogsClient;
  cloudwatch: () => CloudWatchClient;
  lambda: () => LambdaClient;
  iam: () => IAMClient;
  /** VPC endpoints, for syslog ingestion. */
  ec2: () => EC2Client;
}

export function toIsoTime(epochMilliseconds: number | undefined): string | null {
  return epochMilliseconds === undefined ? null : new Date(epochMilliseconds).toISOString();
}

const DESCRIBE_PAGE_SIZE = 50;
const ARN_WILDCARD_SUFFIX = ':*';

/** DescribeLogGroups searches by prefix, so longer names sharing it are skipped. */
export async function describeLogGroup(
  client: CloudWatchLogsClient,
  logGroupName: string,
): Promise<LogGroup> {
  const pages = paginateDescribeLogGroups(
    { client, pageSize: DESCRIBE_PAGE_SIZE },
    { logGroupNamePrefix: logGroupName },
  );
  for await (const page of pages) {
    const match = page.logGroups?.find((group) => group.logGroupName === logGroupName);
    if (match) return match;
  }
  throw notFoundError(`The log group ${logGroupName} does not exist.`);
}

/** The log group ARN without ":*", as anomaly detectors and Lambda permissions name it. */
export function bareLogGroupArn(group: LogGroup): string {
  const arn = group.logGroupArn ?? group.arn ?? '';
  return arn.endsWith(ARN_WILDCARD_SUFFIX) ? arn.slice(0, -ARN_WILDCARD_SUFFIX.length) : arn;
}
