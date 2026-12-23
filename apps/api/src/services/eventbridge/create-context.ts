import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { PipesClient } from '@aws-sdk/client-pipes';
import { SchedulerClient } from '@aws-sdk/client-scheduler';
import { SchemasClient } from '@aws-sdk/client-schemas';
import { SNSClient } from '@aws-sdk/client-sns';
import { GetCallerIdentityCommand } from '@aws-sdk/client-sts';
import type { ServiceContext } from '../service-module.js';
import type { EventBridgeContext } from './eventbridge-context.js';

/**
 * The clients the EventBridge functions run on. Another module that calls those functions, such
 * as ECS for its scheduled tasks, passes a prefix of its own: each client key is used once.
 */
export function createEventBridgeContext(
  { clients, config }: ServiceContext,
  keyPrefix: string,
): EventBridgeContext {
  return {
    eventbridge: clients.provider(keyPrefix, (baseConfig) => new EventBridgeClient(baseConfig)),
    scheduler: clients.provider(
      `${keyPrefix}-scheduler`,
      (baseConfig) => new SchedulerClient(baseConfig),
    ),
    pipes: clients.provider(`${keyPrefix}-pipes`, (baseConfig) => new PipesClient(baseConfig)),
    schemas: clients.provider(
      `${keyPrefix}-schemas`,
      (baseConfig) => new SchemasClient(baseConfig),
    ),
    sqs: clients.sqs,
    // The SNS module owns the "sns" key; a key of its own keeps the two clients apart
    sns: clients.provider(`${keyPrefix}-sns`, (baseConfig) => new SNSClient(baseConfig)),
    lambda: clients.provider(`${keyPrefix}-lambda`, (baseConfig) => new LambdaClient(baseConfig)),
    logs: clients.provider(
      `${keyPrefix}-logs`,
      (baseConfig) => new CloudWatchLogsClient(baseConfig),
    ),
    dynamodb: clients.provider(
      `${keyPrefix}-dynamodb`,
      (baseConfig) => new DynamoDBClient(baseConfig),
    ),
    iam: clients.provider(`${keyPrefix}-iam`, (baseConfig) => new IAMClient(baseConfig)),
    getAccountId: async () => {
      const identity = await clients.sts().send(new GetCallerIdentityCommand({}));
      return identity.Account ?? '';
    },
    region: config.region,
  };
}
