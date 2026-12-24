import { LambdaClient, UpdateAliasCommand } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestLambdaContext } from '../lambda-test-context.js';
import { createVersionsRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const routes = createVersionsRoutes(createTestLambdaContext());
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
});
