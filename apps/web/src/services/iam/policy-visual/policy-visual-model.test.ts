import { describe, expect, it } from 'vitest';

import { readStatement, readVisualPolicy, writeVisualPolicy } from './policy-visual-model';

describe('policy-visual-model', () => {
  describe('readStatement', () => {
    it('should read the service, actions, resources and conditions of a statement', () => {
      // Act
      const statement = readStatement({
        Sid: 'SendOrders',
        Effect: 'Allow',
        Action: ['sqs:SendMessage', 'sqs:ReceiveMessage'],
        Resource: 'arn:aws:sqs:us-east-1:000000000000:orders',
        Condition: { IpAddress: { 'aws:SourceIp': ['10.0.0.0/8', '192.168.0.0/16'] } },
      });

      // Assert
      expect(statement).toEqual({
        kind: 'visual',
        sid: 'SendOrders',
        effect: 'Allow',
        service: 'sqs',
        allActions: false,
        actions: ['SendMessage', 'ReceiveMessage'],
        allResources: false,
        resources: ['arn:aws:sqs:us-east-1:000000000000:orders'],
        conditions: [
          { operator: 'IpAddress', key: 'aws:SourceIp', values: '10.0.0.0/8, 192.168.0.0/16' },
        ],
      });
    });

    it.each([
      [{ Effect: 'Allow', NotAction: 'iam:*', Resource: '*' }, 'it uses NotAction'],
      [
        { Effect: 'Allow', Action: ['sqs:SendMessage', 's3:GetObject'] },
        'it names actions of several services',
      ],
      [{ Effect: 'Allow', Action: 's3:Get*', Resource: '*' }, 'it uses action wildcards'],
      [{ Effect: 'Allow', Action: '*', Resource: '*' }, 'it allows every action of every service'],
      [
        {
          Effect: 'Allow',
          Action: 'sqs:*',
          Resource: '*',
          Condition: { StringEquals: { 'aws:x': { a: 1 } } },
        },
        'its condition has nested values',
      ],
    ])('should keep %j as JSON because %s', (statement, reason) => {
      // Act
      const read = readStatement(statement);

      // Assert
      expect(read).toEqual({ kind: 'raw', statement, reason });
    });
  });

  it('should write the statements back and keep the ones it cannot show', () => {
    // Arrange
    const kept = { Effect: 'Deny', NotAction: 'iam:*', Resource: '*' };
    const policy = readVisualPolicy(
      JSON.stringify({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Action: 'sqs:*', Resource: '*' }, kept],
      }),
    );

    // Act
    const document = policy && writeVisualPolicy(policy);

    // Assert
    expect(JSON.parse(document ?? '')).toEqual({
      Version: '2012-10-17',
      Statement: [{ Effect: 'Allow', Action: 'sqs:*', Resource: '*' }, kept],
    });
  });

  it('should answer null for a document that is not JSON', () => {
    // Act
    const policy = readVisualPolicy('{"Version": ');

    // Assert
    expect(policy).toBeNull();
  });
});
