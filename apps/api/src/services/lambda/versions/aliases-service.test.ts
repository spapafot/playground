import { GetAliasCommand, LambdaClient, UpdateAliasCommand } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestLambdaContext, withApiErrors } from '../lambda-test-context.js';
import { createVersionsRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const routes = withApiErrors(createVersionsRoutes(createTestLambdaContext()));
const ALIAS_PATH = '/functions/orders-api/aliases/live';
const ALIAS_KEY = { FunctionName: 'orders-api', Name: 'live' };

beforeEach(() => {
  lambdaMock.reset();
  lambdaMock.on(UpdateAliasCommand).resolves({ Name: 'live', FunctionVersion: '2' });
});

describe('PATCH /functions/:name/aliases/:alias', () => {
  it.each([
    ['the description', { description: '' }, { Description: '' }],
    ['the version', { functionVersion: '3' }, { FunctionVersion: '3' }],
    [
      'the additional version',
      { additionalVersion: { version: '4', weight: 25 } },
      { RoutingConfig: { AdditionalVersionWeights: { 4: 0.25 } } },
    ],
    [
      'the removed additional version',
      { additionalVersion: null },
      { RoutingConfig: { AdditionalVersionWeights: {} } },
    ],
  ])('should send only %s', async (_name, body, expected) => {
    const response = await callRoute(routes, ALIAS_PATH, 'PATCH', body);

    expect(response.status).toBe(200);
    // toEqual ignores undefined fields, and the SDK doesn't send them
    expect(lambdaMock.commandCalls(UpdateAliasCommand)[0]?.args[0].input).toEqual({
      ...ALIAS_KEY,
      ...expected,
    });
  });

  it('should refuse a weight for a second version that was replaced elsewhere', async () => {
    // Arrange
    lambdaMock
      .on(GetAliasCommand)
      .resolves({ Name: 'live', RoutingConfig: { AdditionalVersionWeights: { 3: 0.1 } } });
    const save = (additionalVersionWeights: Record<string, number>) =>
      callRoute(routes, ALIAS_PATH, 'PATCH', {
        additionalVersion: { version: '2', weight: 55 },
        loaded: { additionalVersionWeights },
      });

    // Act
    const refused = await save({ 2: 25 });
    const saved = await save({ 3: 10 });

    // Assert
    expect(refused).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    expect(saved.status).toBe(200);
    expect(lambdaMock.commandCalls(UpdateAliasCommand)).toHaveLength(1);
  });
});
