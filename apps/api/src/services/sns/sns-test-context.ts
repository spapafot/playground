import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { IAMClient } from '@aws-sdk/client-iam';
import { PipesClient } from '@aws-sdk/client-pipes';
import { S3Client } from '@aws-sdk/client-s3';
import { SchedulerClient } from '@aws-sdk/client-scheduler';
import { SNSClient } from '@aws-sdk/client-sns';
import type { SnsContext } from './sns-context.js';

const REGION = 'us-east-1';

/** A context of plain SDK clients, which the unit tests replace with aws-sdk-client-mock. */
export function createTestContext(): SnsContext {
  return {
    sns: () => new SNSClient({ region: REGION }),
    iam: () => new IAMClient({ region: REGION }),
    cloudwatch: () => new CloudWatchClient({ region: REGION }),
    eventbridge: () => new EventBridgeClient({ region: REGION }),
    pipes: () => new PipesClient({ region: REGION }),
    scheduler: () => new SchedulerClient({ region: REGION }),
    s3: () => new S3Client({ region: REGION }),
  };
}
