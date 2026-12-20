import type { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import type { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { EC2Client } from '@aws-sdk/client-ec2';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import type { ClientFactory } from '../../../emulator/client-factory.js';
import { createLogSettingsRoutes } from './log-settings-routes.js';

/**
 * The log group settings routes, with the Lambda client for subscription filter permissions, the
 * IAM client for their roles and the EC2 client for syslog's VPC endpoints. The Logs and
 * CloudWatch clients are the module's own.
 */
export function createLogSettingsArea(
  clients: ClientFactory,
  logs: () => CloudWatchLogsClient,
  cloudwatch: () => CloudWatchClient,
) {
  return createLogSettingsRoutes({
    logs,
    cloudwatch,
    lambda: clients.provider(
      'cloudwatch-logs-lambda',
      (baseConfig) => new LambdaClient(baseConfig),
    ),
    iam: clients.provider('cloudwatch-logs-iam', (baseConfig) => new IAMClient(baseConfig)),
    ec2: clients.provider('cloudwatch-logs-ec2', (baseConfig) => new EC2Client(baseConfig)),
  });
}
