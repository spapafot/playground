import type { Target } from '@aws-sdk/client-eventbridge';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_ID, REGION } from '../eventbridge-test-context.js';
import { ruleTargetSchema, toRuleTarget, toSdkTarget } from './rule-target.js';

const QUEUE_ARN = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:orders`;
const ROLE_ARN = `arn:aws:iam::${ACCOUNT_ID}:role/invoke`;
const API_ARN = `arn:aws:execute-api:${REGION}:${ACCOUNT_ID}:abc123/prod/POST/pets/*`;

describe('toRuleTarget', () => {
  it('should read a target with nothing but an ARN as the defaults of EventBridge', () => {
    expect(toRuleTarget({ Id: 'Target1', Arn: QUEUE_ARN })).toEqual({
      id: 'Target1',
      arn: QUEUE_ARN,
      kind: 'sqs',
      roleArn: null,
      input: null,
      sqsMessageGroupId: null,
      kinesisPartitionKeyPath: null,
      ecsTask: null,
      http: null,
      maximumRetryAttempts: 185,
      maximumEventAgeInSeconds: 86_400,
      deadLetterQueueArn: null,
    });
  });

  it.each([
    [{ InputPath: '$.detail' }, { type: 'path', path: '$.detail' }],
    [{ Input: '{"a":1}' }, { type: 'constant', text: '{"a":1}' }],
    [
      { InputTransformer: { InputPathsMap: { id: '$.id' }, InputTemplate: '"<id>"' } },
      { type: 'transformer', paths: { id: '$.id' }, template: '"<id>"' },
    ],
  ])('should read the input of %j', (parameters, input) => {
    expect(toRuleTarget({ Id: 'Target1', Arn: QUEUE_ARN, ...parameters }).input).toEqual(input);
  });
});

describe('toSdkTarget', () => {
  it('should write back every setting it reads', () => {
    // Arrange
    const target: Target = {
      Id: 'Target1',
      Arn: API_ARN,
      RoleArn: ROLE_ARN,
      InputTransformer: { InputPathsMap: { id: '$.id' }, InputTemplate: '{"id": <id>}' },
      HttpParameters: {
        PathParameterValues: ['$.detail.id'],
        HeaderParameters: { 'x-team': 'orders' },
        QueryStringParameters: { page: '1' },
      },
      RetryPolicy: { MaximumRetryAttempts: 2, MaximumEventAgeInSeconds: 60 },
      DeadLetterConfig: { Arn: QUEUE_ARN },
    };

    // Act
    const input = ruleTargetSchema.parse(
      Object.fromEntries(
        Object.entries(toRuleTarget(target)).filter(([, value]) => value !== null),
      ),
    );

    // Assert
    expect(toSdkTarget({ ...input, id: 'Target1' })).toEqual(target);
  });
});

describe('ruleTargetSchema', () => {
  it.each([
    ['a FIFO queue without a message group ID', { arn: `${QUEUE_ARN}.fifo` }],
    [
      'a target that needs a role and has none',
      { arn: `arn:aws:codebuild:${REGION}:${ACCOUNT_ID}:project/orders` },
    ],
    ['a constant that is not JSON', { arn: QUEUE_ARN, input: { type: 'constant', text: 'hi' } }],
    ['a path that does not start with $', { arn: QUEUE_ARN, input: { type: 'path', path: 'id' } }],
  ])('should refuse %s', (_case, target) => {
    expect(ruleTargetSchema.safeParse(target).success).toBe(false);
  });
});
