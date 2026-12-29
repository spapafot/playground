import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { IAMClient } from '@aws-sdk/client-iam';
import { SFNClient } from '@aws-sdk/client-sfn';
import { mockClient } from 'aws-sdk-client-mock';
import type { StepFunctionsContext } from './stepfunctions-common.js';

export const TEST_ACCOUNT_ID = '000000000000';
export const TEST_MACHINE_ARN = `arn:aws:states:us-east-1:${TEST_ACCOUNT_ID}:stateMachine:orders`;
export const TEST_ROLE_ARN = `arn:aws:iam::${TEST_ACCOUNT_ID}:role/orders-role`;

/** The clients of the module as mocks, and the context that hands them out. */
export function createTestContext() {
  const mocks = {
    sfn: mockClient(SFNClient),
    iam: mockClient(IAMClient),
    logs: mockClient(CloudWatchLogsClient),
    cloudwatch: mockClient(CloudWatchClient),
  };
  const context: StepFunctionsContext = {
    sfn: () => new SFNClient({}),
    iam: () => new IAMClient({}),
    logs: () => new CloudWatchLogsClient({}),
    cloudwatch: () => new CloudWatchClient({}),
    getAccountId: () => Promise.resolve(TEST_ACCOUNT_ID),
    region: 'us-east-1',
  };
  return { context, mocks };
}

export function awsError(name: string, message = name): Error {
  return Object.assign(new Error(message), { name });
}
