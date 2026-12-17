import { describe, expect, it } from 'vitest';

import type { RoleStatement } from './execution-role-api';
import { groupByService, rowsByAction, rowsByResource, statementSource } from './role-summary';

function statement(overrides: Partial<RoleStatement>): RoleStatement {
  return {
    policyName: 'AWSLambdaBasicExecutionRole',
    policyType: 'managed',
    statementIndex: 0,
    effect: 'Allow',
    actions: ['logs:CreateLogGroup', 'logs:PutLogEvents'],
    resources: ['*'],
    ...overrides,
  };
}

describe('role summary', () => {
  it('should count the actions and resources of each service', () => {
    const services = groupByService([
      statement({}),
      statement({
        policyName: 'orders',
        policyType: 'inline',
        actions: ['sqs:SendMessage', 'logs:PutLogEvents'],
        resources: ['queue-1', 'queue-2'],
      }),
    ]);

    expect(
      services.map(({ label, actionCount, resourceCount }) => [label, actionCount, resourceCount]),
    ).toEqual([
      ['Amazon CloudWatch Logs', 2, 3],
      ['Amazon SQS', 1, 2],
    ]);
  });

  it('should list a service by resource and by action', () => {
    const [logs] = groupByService([statement({})]);

    expect(rowsByResource(logs!)).toEqual([
      {
        name: 'All resources',
        details: ['Allow: logs:CreateLogGroup', 'Allow: logs:PutLogEvents'],
      },
    ]);
    expect(rowsByAction(logs!)).toEqual([
      { name: 'logs:CreateLogGroup', details: ['Allow: All resources'] },
      { name: 'logs:PutLogEvents', details: ['Allow: All resources'] },
    ]);
  });

  it('should name the policy statement a permission comes from', () => {
    expect(statementSource(statement({ policyType: 'inline', policyName: 'orders' }))).toBe(
      'Inline policy orders, statement 0',
    );
  });
});
