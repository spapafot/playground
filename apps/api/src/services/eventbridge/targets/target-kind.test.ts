import { describe, expect, it } from 'vitest';
import { ACCOUNT_ID, REGION } from '../eventbridge-test-context.js';
import { isFifoQueueArn, targetKindFromArn } from './target-kind.js';

describe('targetKindFromArn', () => {
  it.each([
    [`arn:aws:sqs:${REGION}:${ACCOUNT_ID}:orders`, 'sqs'],
    [`arn:aws:events:${REGION}:${ACCOUNT_ID}:event-bus/orders`, 'events'],
    [`arn:aws:events:${REGION}:${ACCOUNT_ID}:api-destination/pets/1a2b`, 'api-destination'],
    [`arn:aws:states:${REGION}:${ACCOUNT_ID}:stateMachine:orders`, 'states'],
    [`arn:aws:execute-api:${REGION}:${ACCOUNT_ID}:abc123/prod/POST/pets`, 'execute-api'],
    ['arn:aws:scheduler:::aws-sdk:sqs:sendMessage', 'aws-sdk'],
    [`arn:aws:codebuild:${REGION}:${ACCOUNT_ID}:project/orders`, 'codebuild'],
    [`arn:aws:redshift:${REGION}:${ACCOUNT_ID}:cluster:orders`, 'other'],
  ])('should read %s as %s', (arn, kind) => {
    expect(targetKindFromArn(arn)).toBe(kind);
  });
});

describe('isFifoQueueArn', () => {
  it('should need a queue whose name ends with .fifo', () => {
    expect(isFifoQueueArn(`arn:aws:sqs:${REGION}:${ACCOUNT_ID}:orders.fifo`)).toBe(true);
    expect(isFifoQueueArn(`arn:aws:sqs:${REGION}:${ACCOUNT_ID}:orders`)).toBe(false);
    expect(isFifoQueueArn(`arn:aws:sns:${REGION}:${ACCOUNT_ID}:orders.fifo`)).toBe(false);
  });
});
