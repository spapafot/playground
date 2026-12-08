import { describe, expect, it } from 'vitest';
import { mergePolicyStatement, queueSendStatement } from './resource-policy.js';

describe('mergePolicyStatement', () => {
  const statement = { Sid: 'AWSEvents_rule_Target1', Effect: 'Allow' };

  it('should create a policy when the resource has none', () => {
    // Act
    const policy = mergePolicyStatement(undefined, statement);

    // Assert
    expect(JSON.parse(policy ?? '')).toEqual({ Version: '2012-10-17', Statement: [statement] });
  });

  it('should replace a statement with the same Sid and keep the others', () => {
    // Arrange
    const existing = JSON.stringify({
      Version: '2012-10-17',
      Statement: [{ Sid: 'Owner' }, { Sid: 'AWSEvents_rule_Target1', Effect: 'Deny' }],
    });

    // Act
    const policy = mergePolicyStatement(existing, statement);

    // Assert
    expect(JSON.parse(policy ?? '').Statement).toEqual([{ Sid: 'Owner' }, statement]);
  });

  it('should report no change when the statement is already there', () => {
    // Arrange
    const existing = JSON.stringify({ Version: '2012-10-17', Statement: [statement] });

    // Act
    const policy = mergePolicyStatement(existing, statement);

    // Assert
    expect(policy).toBeNull();
  });
});

describe('queueSendStatement', () => {
  it('should let the service send to the queue only for the source', () => {
    expect(
      queueSendStatement(
        'topic-subscription-arn:aws:sns:us-east-1:000000000000:orders',
        'sns.amazonaws.com',
        'arn:aws:sqs:us-east-1:000000000000:orders-queue',
        'arn:aws:sns:us-east-1:000000000000:orders',
      ),
    ).toEqual({
      Sid: 'topic-subscription-arn:aws:sns:us-east-1:000000000000:orders',
      Effect: 'Allow',
      Principal: { Service: 'sns.amazonaws.com' },
      Action: 'sqs:SendMessage',
      Resource: 'arn:aws:sqs:us-east-1:000000000000:orders-queue',
      Condition: { ArnEquals: { 'aws:SourceArn': 'arn:aws:sns:us-east-1:000000000000:orders' } },
    });
  });
});
