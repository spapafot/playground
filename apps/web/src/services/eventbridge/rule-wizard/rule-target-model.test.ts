import { describe, expect, it } from 'vitest';

import { createSqsTarget } from '../eventbridge-test-data';
import type { RuleTarget } from '../eventbridge-types';
import {
  buildTargetInput,
  createEmptyTarget,
  type RuleTargetDraft,
  targetToDraft,
  validateTarget,
} from './rule-target-model';

const QUEUE_ARN = 'arn:aws:sqs:us-east-1:000000000000:orders';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/invoke';
const DEFAULT_DELIVERY = { maximumRetryAttempts: 185, maximumEventAgeInSeconds: 86_400 };

function createDraft(changes: Partial<RuleTargetDraft> = {}): RuleTargetDraft {
  return { ...createEmptyTarget(), kind: 'sqs', arn: QUEUE_ARN, ...changes };
}

describe('validateTarget', () => {
  it('should accept a queue with the default settings', () => {
    expect(validateTarget(createDraft(), 'default')).toEqual({});
  });

  it('should require a message group ID for FIFO queue targets', () => {
    expect(validateTarget(createDraft({ arn: `${QUEUE_ARN}.fifo` }), 'default')).toEqual({
      messageGroupId: 'Message group ID is required for FIFO queues.',
    });
  });

  it('should require an execution role for event bus targets', () => {
    const target = createDraft({
      kind: 'events',
      arn: 'arn:aws:events:us-east-1:000000000000:event-bus/orders-bus',
      role: { mode: 'existing', roleArn: null },
    });

    expect(validateTarget(target, 'default')).toEqual({ role: 'Choose a service role.' });
  });

  it('should refuse the bus of the rule as its target', () => {
    const target = createDraft({
      kind: 'events',
      arn: 'arn:aws:events:us-east-1:000000000000:event-bus/default',
    });

    expect(validateTarget(target, 'default')).toEqual({
      arn: 'Choose another event bus than the one of this rule.',
    });
  });

  it.each<[string, Partial<RuleTargetDraft>, string[]]>([
    ['a path without $', { inputType: 'path', inputPath: 'detail' }, ['inputPath']],
    [
      'a constant that is not JSON',
      { inputType: 'constant', constantInput: 'hi' },
      ['constantInput'],
    ],
    [
      'a transformer without a template and with a broken input path',
      { inputType: 'transformer', inputPaths: '{"id": "detail.id"}' },
      ['inputPaths', 'inputTemplate'],
    ],
  ])('should refuse %s', (_case, changes, fields) => {
    expect(Object.keys(validateTarget(createDraft(changes), 'default'))).toEqual(fields);
  });

  it('should refuse two headers with the same name', () => {
    const target = createDraft({
      kind: 'execute-api',
      arn: 'arn:aws:execute-api:us-east-1:000000000000:abc/prod/POST/pets',
      http: {
        pathParameters: '',
        headers: [
          { key: 'x-a', value: '1' },
          { key: 'x-a', value: '2' },
        ],
        queryStrings: [],
      },
    });

    expect(validateTarget(target, 'default')).toEqual({ headers: 'Use each name only once.' });
  });
});

describe('buildTargetInput', () => {
  it('should leave out a role that the target does not use', () => {
    const role = { mode: 'existing' as const, roleArn: ROLE_ARN };

    expect(buildTargetInput(createDraft({ role }))).toEqual({
      arn: QUEUE_ARN,
      ...DEFAULT_DELIVERY,
    });
    expect(buildTargetInput(createDraft({ role, usesRole: true })).roleArn).toBe(ROLE_ARN);
  });

  it.each<[string, Partial<RuleTarget>]>([
    ['a path input', { input: { type: 'path', path: '$.detail' } }],
    [
      'a transformer, a role and a dead-letter queue',
      {
        input: { type: 'transformer', paths: { id: '$.detail.id' }, template: '"<id>"' },
        roleArn: ROLE_ARN,
        maximumRetryAttempts: 2,
        maximumEventAgeInSeconds: 3600,
        deadLetterQueueArn: `${QUEUE_ARN}-dlq`,
      },
    ],
    [
      'a request with parameters',
      {
        kind: 'execute-api',
        arn: 'arn:aws:execute-api:us-east-1:000000000000:abc/prod/POST/pets/*/*',
        http: {
          pathParameters: ['$.detail.id', '2'],
          headers: { 'x-a': '1' },
          queryStrings: { page: '1' },
        },
      },
    ],
    [
      'a Kinesis stream with a partition key path',
      {
        kind: 'kinesis',
        arn: 'arn:aws:kinesis:us-east-1:000000000000:stream/orders',
        roleArn: ROLE_ARN,
        kinesisPartitionKeyPath: '$.detail.id',
      },
    ],
  ])('should send back %s as it was read', (_case, changes) => {
    // Arrange
    const target = createSqsTarget(changes);
    // The API reads the kind from the ARN, and takes no empty settings
    const settings = Object.fromEntries(
      Object.entries(target).filter(([name, value]) => name !== 'kind' && value !== null),
    );

    // Act
    const input = buildTargetInput(targetToDraft(target));

    // Assert
    expect(input).toEqual(settings);
  });
});
