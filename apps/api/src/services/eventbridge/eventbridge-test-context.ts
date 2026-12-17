import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { SNSClient } from '@aws-sdk/client-sns';
import { SQSClient } from '@aws-sdk/client-sqs';
import type { EventBridgeContext } from './eventbridge-context.js';

export const ACCOUNT_ID = '000000000000';
export const REGION = 'us-east-1';

/** A context of plain SDK clients, which the unit tests replace with aws-sdk-client-mock. */
export function createTestContext(): EventBridgeContext {
  return {
    eventbridge: () => new EventBridgeClient({ region: REGION }),
    sqs: () => new SQSClient({ region: REGION }),
    sns: () => new SNSClient({ region: REGION }),
    lambda: () => new LambdaClient({ region: REGION }),
    getAccountId: async () => ACCOUNT_ID,
    region: REGION,
  };
}
