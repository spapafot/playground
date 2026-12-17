import {
  AddPermissionCommand,
  CreateFunctionUrlConfigCommand,
  GetFunctionConfigurationCommand,
  GetFunctionUrlConfigCommand,
  GetPolicyCommand,
  LambdaClient,
} from '@aws-sdk/client-lambda';
import { putFunctionUrlConfig } from './function-url-service.js';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  activeConfiguration,
  lambdaNotFound,
  TEST_FUNCTION_NAME as FUNCTION_NAME,
  createTestLambdaContext,
} from '../lambda-test-context.js';

const lambdaMock = mockClient(LambdaClient);

const context = createTestLambdaContext();

beforeEach(() => {
  lambdaMock.reset();
});

describe('function URL', () => {
  it('should create the URL and add the public statement for auth type NONE', async () => {
    // Arrange
    const urlConfig = {
      FunctionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
      AuthType: 'NONE' as const,
    };
    lambdaMock.on(GetFunctionUrlConfigCommand).rejectsOnce(lambdaNotFound()).resolves(urlConfig);
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    lambdaMock.on(CreateFunctionUrlConfigCommand).resolves(urlConfig);
    lambdaMock.on(GetPolicyCommand).rejects(lambdaNotFound());
    lambdaMock.on(AddPermissionCommand).resolves({});

    // Act
    const saved = await putFunctionUrlConfig(context, FUNCTION_NAME, { authType: 'NONE' });

    // Assert
    expect(saved.functionUrl).toBe(urlConfig.FunctionUrl);
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toMatchObject({
      StatementId: 'FunctionURLAllowPublicAccess',
      Action: 'lambda:InvokeFunctionUrl',
      Principal: '*',
      FunctionUrlAuthType: 'NONE',
    });
  });
});
