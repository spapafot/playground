import {
  CloudWatchLogsClient,
  CreateLogGroupCommand,
  DescribeResourcePoliciesCommand,
  PutResourcePolicyCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import {
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  SetQueueAttributesCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNT_ID, createTestContext, REGION } from '../eventbridge-test-context.js';
import { grantTargetAccess, permissionStatementId } from './target-access.js';

const QUEUE_ARN = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:orders`;
const RULE_ARN = `arn:aws:events:${REGION}:${ACCOUNT_ID}:rule/order-created`;
const ROLE_ARN = `arn:aws:iam::${ACCOUNT_ID}:role/invoke`;
const LOGS_ARN = `arn:aws:logs:${REGION}:${ACCOUNT_ID}:log-group`;

const sqsMock = mockClient(SQSClient);
const logsMock = mockClient(CloudWatchLogsClient);
const context = createTestContext();

const grant = (target: object) =>
  grantTargetAccess(context, 'default', 'order-created', RULE_ARN, [
    { Id: 'Target1', Arn: QUEUE_ARN, ...target },
  ]);

describe('permissionStatementId', () => {
  it('should name custom buses in the statement ID so rules on two buses differ', () => {
    // Act
    const ids = [
      permissionStatementId('default', 'rule', 'Target1'),
      permissionStatementId('orders-bus', 'rule', 'Target1'),
    ];

    // Assert
    expect(ids).toEqual(['AWSEvents_rule_Target1', 'AWSEvents_orders-bus_rule_Target1']);
  });
});

describe('grantTargetAccess', () => {
  beforeEach(() => {
    sqsMock.reset();
    logsMock.reset();
    sqsMock.on(GetQueueUrlCommand).resolves({ QueueUrl: 'https://queue' });
    sqsMock.on(GetQueueAttributesCommand).resolves({ Attributes: {} });
    sqsMock.on(SetQueueAttributesCommand).resolves({});
    logsMock.on(CreateLogGroupCommand).resolves({});
    logsMock.on(PutResourcePolicyCommand).resolves({});
  });

  it('should leave the queue policy alone when the target has an execution role', async () => {
    await grant({ RoleArn: ROLE_ARN });

    expect(sqsMock.commandCalls(SetQueueAttributesCommand)).toHaveLength(0);
  });

  it('should let the rule send to the dead-letter queue, also next to a role', async () => {
    await grant({ RoleArn: ROLE_ARN, DeadLetterConfig: { Arn: `${QUEUE_ARN}-dlq` } });

    const [call] = sqsMock.commandCalls(SetQueueAttributesCommand);
    expect(JSON.parse(call?.args[0].input.Attributes?.Policy ?? '')).toMatchObject({
      Statement: [
        {
          Sid: 'AWSEvents_order-created_Target1_dlq',
          Principal: { Service: 'events.amazonaws.com' },
          Resource: `${QUEUE_ARN}-dlq`,
          Condition: { ArnEquals: { 'aws:SourceArn': RULE_ARN } },
        },
      ],
    });
  });

  it('should create the log group and keep the other statements of the account policy', async () => {
    // Arrange
    const otherStatement = { Sid: 'Other', Effect: 'Allow' };
    logsMock.on(DescribeResourcePoliciesCommand).resolves({
      resourcePolicies: [
        {
          policyName: 'TrustEventsToStoreLogEvents',
          policyDocument: JSON.stringify({ Version: '2012-10-17', Statement: [otherStatement] }),
        },
      ],
    });

    // Act
    await grant({ Arn: `${LOGS_ARN}:/aws/events/orders` });

    // Assert
    expect(logsMock.commandCalls(CreateLogGroupCommand)[0]?.args[0].input).toEqual({
      logGroupName: '/aws/events/orders',
    });
    const [call] = logsMock.commandCalls(PutResourcePolicyCommand);
    expect(JSON.parse(call?.args[0].input.policyDocument ?? '')).toMatchObject({
      Statement: [
        otherStatement,
        { Sid: 'TrustEventsToStoreLogEvent', Resource: `${LOGS_ARN}:/aws/events/*:*` },
      ],
    });
  });

  it('should name a log group outside /aws/events/ in its own statement', async () => {
    logsMock.on(DescribeResourcePoliciesCommand).resolves({ resourcePolicies: [] });

    await grant({ Arn: `${LOGS_ARN}:orders` });

    const [call] = logsMock.commandCalls(PutResourcePolicyCommand);
    expect(JSON.parse(call?.args[0].input.policyDocument ?? '')).toMatchObject({
      Statement: [{ Sid: 'AWSEventsordercreatedTarget1', Resource: `${LOGS_ARN}:orders:*` }],
    });
  });
});
