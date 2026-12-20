import { describe, expect, it } from 'vitest';

import { TEST_CATALOG } from './policy-actions-test-data';
import { countServices, summarizePolicy } from './policy-summary-model';

describe('summarizePolicy', () => {
  it('should describe full and limited access levels per service', () => {
    // Arrange
    const document = JSON.stringify({
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Action: ['sqs:SendMessage', 'sqs:List*', 'logs:*'],
          Resource: 'arn:aws:sqs:us-east-1:000000000000:orders',
          Condition: { Bool: { 'aws:SecureTransport': 'true' } },
        },
        { Effect: 'Deny', Action: 'sqs:AddPermission', Resource: '*' },
      ],
    });

    // Act
    const summary = summarizePolicy(document, TEST_CATALOG);

    // Assert
    expect(summary).toEqual({
      catalogSize: 2,
      allow: [
        {
          service: 'CloudWatch Logs',
          serviceCount: 'one',
          accessLevel: ['Full access'],
          resources: ['arn:aws:sqs:us-east-1:000000000000:orders'],
          conditions: ['aws:SecureTransport Bool true'],
        },
        {
          service: 'SQS',
          serviceCount: 'one',
          accessLevel: ['Full: List, Write'],
          resources: ['arn:aws:sqs:us-east-1:000000000000:orders'],
          conditions: ['aws:SecureTransport Bool true'],
        },
      ],
      deny: [
        {
          service: 'SQS',
          serviceCount: 'one',
          accessLevel: ['Full: Permissions management'],
          resources: ['All resources'],
          conditions: ['None'],
        },
      ],
    });
  });

  it('should name services and actions the catalog does not know', () => {
    // Arrange
    const document = JSON.stringify({
      Statement: [
        { Effect: 'Allow', Action: ['states:StartExecution', 'sqs:Purge*'], Resource: '*' },
        { Effect: 'Allow', NotAction: 'iam:*', Resource: '*' },
      ],
    });

    // Act
    const summary = summarizePolicy(document, TEST_CATALOG);

    // Assert
    expect(summary?.allow.map(({ service, accessLevel }) => [service, accessLevel])).toEqual([
      ['All services', ['All actions except iam:*']],
      ['SQS', ['Unknown actions: Purge*']],
      ['states', ['StartExecution']],
    ]);
  });

  it('should count only catalog services, and all of them for every action', () => {
    // Arrange
    const summarize = (statements: unknown[]) =>
      summarizePolicy(JSON.stringify({ Statement: statements }), TEST_CATALOG);

    // Act
    const partial = summarize([
      { Effect: 'Allow', Action: ['sqs:SendMessage', 'foo:Bar'], Resource: '*' },
      { Effect: 'Allow', NotAction: 'iam:*', Resource: '*' },
    ]);
    const everything = summarize([{ Effect: 'Allow', Action: '*', Resource: '*' }]);

    // Assert
    expect(countServices(partial?.allow ?? [], TEST_CATALOG.length)).toBe(1);
    expect(countServices(everything?.allow ?? [], TEST_CATALOG.length)).toBe(TEST_CATALOG.length);
  });
});
