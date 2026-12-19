import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { SimulationResult } from './policy-simulator-service.js';

const app = liveApp();
const ACCOUNT_ARN = 'arn:aws:iam::000000000000';
const createdUsers: string[] = [];

function send(path: string, method = 'GET', body?: unknown) {
  return app.request(`/api/iam${path}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function simulate(body: unknown): Promise<SimulationResult[]> {
  const response = await send('/policy-simulator/simulations', 'POST', body);
  expect(response.status).toBe(200);
  return ((await response.json()) as { results: SimulationResult[] }).results;
}

function policy(statements: Record<string, unknown>[]): string {
  return JSON.stringify({ Version: '2012-10-17', Statement: statements });
}

describeLive('IAM policy simulator (live emulator)', () => {
  afterAll(async () => {
    for (const userName of createdUsers) await send(`/users/${userName}`, 'DELETE');
  });

  it("should evaluate a user's policies, including an explicit deny with a context value", async () => {
    // Arrange
    const userName = uniqueName('lc-iam-sim');
    expect((await send('/users', 'POST', { userName })).status).toBe(201);
    createdUsers.push(userName);
    const document = policy([
      { Effect: 'Allow', Action: 'sqs:*', Resource: '*' },
      {
        Effect: 'Deny',
        Action: 'sqs:DeleteQueue',
        Resource: '*',
        Condition: { StringEquals: { 'aws:RequestedRegion': 'us-east-1' } },
      },
    ]);
    const put = await send(`/users/${userName}/inline-policies/sim`, 'PUT', { document });
    expect(put.status).toBe(204);
    const source = { type: 'principal', arn: `${ACCOUNT_ARN}:user/${userName}` };

    // Act
    const keys = await send('/policy-simulator/context-keys', 'POST', { source });
    const results = await simulate({
      source,
      actions: ['sqs:SendMessage', 'sqs:DeleteQueue', 'sns:Publish'],
      contextEntries: [{ key: 'aws:RequestedRegion', type: 'string', values: ['us-east-1'] }],
    });

    // Assert
    expect(await keys.json()).toEqual({ contextKeys: ['aws:RequestedRegion'] });
    expect(results.map(({ action, decision }) => [action, decision])).toEqual([
      ['sqs:SendMessage', 'allowed'],
      ['sqs:DeleteQueue', 'explicitDeny'],
      ['sns:Publish', 'implicitDeny'],
    ]);
    expect(results[0]?.matchedPolicies).toEqual([`user_${userName}_sim`]);
  });

  it('should evaluate a custom policy against each resource and a boundary', async () => {
    // Act
    const results = await simulate({
      source: {
        type: 'custom',
        policies: [policy([{ Effect: 'Allow', Action: 's3:*', Resource: 'arn:aws:s3:::lc-a/*' }])],
        permissionsBoundary: policy([{ Effect: 'Allow', Action: 's3:GetObject', Resource: '*' }]),
      },
      actions: ['s3:GetObject', 's3:PutObject'],
      resources: ['arn:aws:s3:::lc-a/key', 'arn:aws:s3:::lc-b/key'],
    });

    // Assert
    expect(results.map(({ action, resource, decision }) => [action, resource, decision])).toEqual([
      ['s3:GetObject', 'arn:aws:s3:::lc-a/key', 'allowed'],
      ['s3:GetObject', 'arn:aws:s3:::lc-b/key', 'implicitDeny'],
      ['s3:PutObject', 'arn:aws:s3:::lc-a/key', 'implicitDeny'],
      ['s3:PutObject', 'arn:aws:s3:::lc-b/key', 'implicitDeny'],
    ]);
  });

  it('should answer 404 for a user that does not exist', async () => {
    // Act
    const response = await send('/policy-simulator/simulations', 'POST', {
      source: { type: 'principal', arn: `${ACCOUNT_ARN}:user/${uniqueName('lc-iam-missing')}` },
      actions: ['sqs:SendMessage'],
    });

    // Assert
    expect(response.status).toBe(404);
  });
});
