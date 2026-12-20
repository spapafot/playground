import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { EC2Client } from '@aws-sdk/client-ec2';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import type { LogSettingsClients } from './log-settings-clients.js';

const REGION = { region: 'us-east-1' };
export const GROUP_NAME = '/aws/lambda/orders';
export const GROUP_ARN = `arn:aws:logs:us-east-1:000000000000:log-group:${GROUP_NAME}`;

/** Real clients, for tests that intercept them with aws-sdk-client-mock. */
export function createTestClients(): LogSettingsClients {
  return {
    logs: () => new CloudWatchLogsClient(REGION),
    cloudwatch: () => new CloudWatchClient(REGION),
    lambda: () => new LambdaClient(REGION),
    iam: () => new IAMClient(REGION),
    ec2: () => new EC2Client(REGION),
  };
}

/** A log group as DescribeLogGroups answers it. */
export function describedGroup(name = GROUP_NAME) {
  return {
    logGroupName: name,
    arn: `arn:aws:logs:us-east-1:000000000000:log-group:${name}:*`,
    logGroupArn: `arn:aws:logs:us-east-1:000000000000:log-group:${name}`,
  };
}

export function sdkError(name: string, message = name) {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 400 } });
}
