import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { IAMClient } from '@aws-sdk/client-iam';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { PipesClient } from '@aws-sdk/client-pipes';
import { SchedulerClient } from '@aws-sdk/client-scheduler';
import { SchemasClient } from '@aws-sdk/client-schemas';
import { SNSClient } from '@aws-sdk/client-sns';
import { SQSClient } from '@aws-sdk/client-sqs';
import type { EventBridgeContext } from './eventbridge-context.js';

export const ACCOUNT_ID = '000000000000';
export const REGION = 'us-east-1';

/** A context of plain SDK clients, which the unit tests replace with aws-sdk-client-mock. */
export function createTestContext(): EventBridgeContext {
  return {
    eventbridge: () => new EventBridgeClient({ region: REGION }),
    scheduler: () => new SchedulerClient({ region: REGION }),
    pipes: () => new PipesClient({ region: REGION }),
    schemas: () => new SchemasClient({ region: REGION }),
    sqs: () => new SQSClient({ region: REGION }),
    sns: () => new SNSClient({ region: REGION }),
    lambda: () => new LambdaClient({ region: REGION }),
    logs: () => new CloudWatchLogsClient({ region: REGION }),
    dynamodb: () => new DynamoDBClient({ region: REGION }),
    iam: () => new IAMClient({ region: REGION }),
    getAccountId: async () => ACCOUNT_ID,
    region: REGION,
  };
}
