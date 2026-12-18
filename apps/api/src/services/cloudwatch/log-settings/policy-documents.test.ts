import { describe, expect, it } from 'vitest';
import { logGroupNameFromArn } from './anomaly-detectors-service.js';
import {
  buildRuleBody,
  toContributorInsightsRule,
  type ContributorInsightsRuleInput,
} from './contributor-insights-service.js';
import { buildPolicyDocument, readPolicyDocument } from './data-protection-service.js';

describe('data protection policy documents', () => {
  it('should audit and mask the same identifiers and read them back', () => {
    // Arrange
    const input = {
      dataIdentifiers: ['EmailAddress', 'IpAddress'] as const,
      auditLogGroupName: '/lc-cw/audit',
    };

    // Act
    const document = buildPolicyDocument({ ...input, dataIdentifiers: [...input.dataIdentifiers] });

    // Assert
    const statements = (JSON.parse(document) as { Statement: Array<{ Operation: object }> })
      .Statement;
    expect(statements.map((statement) => Object.keys(statement.Operation))).toEqual([
      ['Audit'],
      ['Deidentify'],
    ]);
    expect(readPolicyDocument(document)).toEqual({
      dataIdentifiers: ['EmailAddress', 'IpAddress'],
      auditLogGroupName: '/lc-cw/audit',
    });
  });

  it('should read a document it cannot parse as one without identifiers', () => {
    expect(readPolicyDocument('not json')).toEqual({
      dataIdentifiers: [],
      auditLogGroupName: null,
    });
  });
});

describe('Contributor Insights rule bodies', () => {
  const input: ContributorInsightsRuleInput = {
    name: 'top-users',
    logGroupNames: ['/aws/lambda/orders'],
    logFormat: 'JSON',
    keys: ['$.user'],
    aggregateOn: 'Sum',
    valueField: '$.bytes',
    filters: [
      { match: '$.status', operator: 'In', values: ['500', '503'] },
      { match: '$.bytes', operator: 'GreaterThan', values: [100] },
      { match: '$.region', operator: 'IsPresent', values: true },
    ],
    enabled: true,
  };

  it('should write the filters in the rule syntax', () => {
    const body = JSON.parse(buildRuleBody(input)) as {
      Contribution: { Filters: unknown[]; ValueOf: string };
    };

    expect(body.Contribution.ValueOf).toBe('$.bytes');
    expect(body.Contribution.Filters).toEqual([
      { Match: '$.status', In: ['500', '503'] },
      { Match: '$.bytes', GreaterThan: 100 },
      { Match: '$.region', IsPresent: true },
    ]);
  });

  it('should read back the rule it wrote', () => {
    const rule = toContributorInsightsRule({
      Name: 'top-users',
      State: 'ENABLED',
      Schema: 'CloudWatchLogRule/1',
      Definition: buildRuleBody(input),
      ManagedRule: false,
      ApplyOnTransformedLogs: false,
    });

    expect(rule).toMatchObject({ ...input, definition: expect.any(String) });
  });

  it('should skip a rule whose body is not JSON', () => {
    expect(toContributorInsightsRule({ Name: 'x', Definition: '{' } as never)).toBeNull();
  });
});

describe('anomaly detector log groups', () => {
  it('should take the log group name from an ARN with or without ":*"', () => {
    const arn = 'arn:aws:logs:us-east-1:000000000000:log-group:/aws/lambda/orders';
    expect(logGroupNameFromArn(arn)).toBe('/aws/lambda/orders');
    expect(logGroupNameFromArn(`${arn}:*`)).toBe('/aws/lambda/orders');
  });
});
