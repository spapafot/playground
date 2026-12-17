import {
  DeleteFunctionConcurrencyCommand,
  GetAccountSettingsCommand,
  GetFunctionConcurrencyCommand,
  GetFunctionConfigurationCommand,
  GetFunctionRecursionConfigCommand,
  LambdaClient,
  ListProvisionedConcurrencyConfigsCommand,
  PutFunctionConcurrencyCommand,
  PutFunctionRecursionConfigCommand,
  PutProvisionedConcurrencyConfigCommand,
} from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  callRoute,
  createTestLambdaContext,
  lambdaNotFound,
  TEST_FUNCTION_ARN,
  TEST_FUNCTION_NAME,
  withApiErrors,
} from '../lambda-test-context.js';
import { createConcurrencyRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const FUNCTION_PATH = `/functions/${TEST_FUNCTION_NAME}`;
const routes = withApiErrors(createConcurrencyRoutes(createTestLambdaContext()));

beforeEach(() => {
  lambdaMock.reset();
  lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
});

describe('GET /functions/:name/concurrency', () => {
  it('should answer the reserved, account, recursion and provisioned settings', async () => {
    // Arrange
    lambdaMock.on(GetFunctionConcurrencyCommand).resolves({ ReservedConcurrentExecutions: 5 });
    lambdaMock.on(GetFunctionRecursionConfigCommand).resolves({ RecursiveLoop: 'Allow' });
    lambdaMock.on(GetAccountSettingsCommand).resolves({
      AccountLimit: { ConcurrentExecutions: 1000, UnreservedConcurrentExecutions: 995 },
    });
    lambdaMock.on(ListProvisionedConcurrencyConfigsCommand).resolves({
      ProvisionedConcurrencyConfigs: [
        {
          FunctionArn: `${TEST_FUNCTION_ARN}:live`,
          RequestedProvisionedConcurrentExecutions: 2,
          AvailableProvisionedConcurrentExecutions: 1,
          AllocatedProvisionedConcurrentExecutions: 1,
          Status: 'IN_PROGRESS',
          LastModified: '2026-12-01T10:00:00+0000',
        },
      ],
    });

    // Act
    const response = await callRoute(routes, `${FUNCTION_PATH}/concurrency`);

    // Assert
    expect(response.body).toEqual({
      concurrency: {
        reserved: 5,
        unreservedAccount: 995,
        accountLimit: 1000,
        recursiveLoop: 'Allow',
        provisioned: [
          {
            qualifier: 'live',
            requested: 2,
            available: 1,
            allocated: 1,
            status: 'IN_PROGRESS',
            statusReason: null,
            lastModified: '2026-12-01T10:00:00.000Z',
          },
        ],
      },
    });
  });

  it('should answer 404 for a missing function', async () => {
    // Arrange
    lambdaMock
      .on(GetFunctionConcurrencyCommand)
      .rejects(Object.assign(lambdaNotFound(), { $metadata: { httpStatusCode: 404 } }));

    // Act
    const response = await callRoute(routes, `${FUNCTION_PATH}/concurrency`);

    // Assert
    expect(response.status).toBe(404);
  });
});

describe('PUT /functions/:name/concurrency', () => {
  it('should reserve concurrency, 0 included, which throttles the function', async () => {
    // Arrange
    lambdaMock.on(PutFunctionConcurrencyCommand).resolves({});

    // Act
    const response = await callRoute(routes, `${FUNCTION_PATH}/concurrency`, 'PUT', {
      reserved: 0,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(lambdaMock.commandCalls(PutFunctionConcurrencyCommand)[0]?.args[0].input).toEqual({
      FunctionName: TEST_FUNCTION_NAME,
      ReservedConcurrentExecutions: 0,
    });
  });

  it('should remove the reservation for null', async () => {
    // Arrange
    lambdaMock.on(DeleteFunctionConcurrencyCommand).resolves({});

    // Act
    const response = await callRoute(routes, `${FUNCTION_PATH}/concurrency`, 'PUT', {
      reserved: null,
    });

    // Assert
    expect(response.status).toBe(204);
    expect(lambdaMock.commandCalls(DeleteFunctionConcurrencyCommand)).toHaveLength(1);
  });

  it('should refuse a negative number', async () => {
    const response = await callRoute(routes, `${FUNCTION_PATH}/concurrency`, 'PUT', {
      reserved: -1,
    });

    expect(response.status).toBe(400);
    expect(lambdaMock.calls()).toHaveLength(0);
  });
});

describe('recursive loop detection and provisioned concurrency', () => {
  it('should save the recursive loop setting', async () => {
    // Arrange
    lambdaMock.on(PutFunctionRecursionConfigCommand).resolves({});

    // Act
    await callRoute(routes, `${FUNCTION_PATH}/recursive-loop`, 'PUT', { recursiveLoop: 'Allow' });

    // Assert
    expect(lambdaMock.commandCalls(PutFunctionRecursionConfigCommand)[0]?.args[0].input).toEqual({
      FunctionName: TEST_FUNCTION_NAME,
      RecursiveLoop: 'Allow',
    });
  });

  it('should provision concurrency for the qualifier in the path', async () => {
    // Arrange
    lambdaMock.on(PutProvisionedConcurrencyConfigCommand).resolves({});

    // Act
    const response = await callRoute(
      routes,
      `${FUNCTION_PATH}/provisioned-concurrency/live`,
      'PUT',
      { concurrentExecutions: 3 },
    );

    // Assert
    expect(response.status).toBe(204);
    expect(
      lambdaMock.commandCalls(PutProvisionedConcurrencyConfigCommand)[0]?.args[0].input,
    ).toEqual({
      FunctionName: TEST_FUNCTION_NAME,
      Qualifier: 'live',
      ProvisionedConcurrentExecutions: 3,
    });
  });

  it('should refuse to provision nothing', async () => {
    const response = await callRoute(
      routes,
      `${FUNCTION_PATH}/provisioned-concurrency/live`,
      'PUT',
      { concurrentExecutions: 0 },
    );

    expect(response.status).toBe(400);
  });
});
