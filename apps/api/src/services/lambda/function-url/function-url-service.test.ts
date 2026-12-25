import {
  AddPermissionCommand,
  CreateFunctionUrlConfigCommand,
  GetFunctionConfigurationCommand,
  GetFunctionUrlConfigCommand,
  GetPolicyCommand,
  LambdaClient,
  RemovePermissionCommand,
  UpdateFunctionUrlConfigCommand,
} from '@aws-sdk/client-lambda';
import { createFunctionUrlConfig, updateFunctionUrlConfig } from './function-url-service.js';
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
  it('should create the URL and add both public statements for auth type NONE', async () => {
    // Arrange
    const urlConfig = {
      FunctionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
      AuthType: 'NONE' as const,
    };
    lambdaMock.on(GetFunctionUrlConfigCommand).resolves(urlConfig);
    lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
    lambdaMock.on(CreateFunctionUrlConfigCommand).resolves(urlConfig);
    lambdaMock.on(GetPolicyCommand).rejects(lambdaNotFound());
    lambdaMock.on(AddPermissionCommand).resolves({});

    // Act
    const saved = await createFunctionUrlConfig(context, FUNCTION_NAME, { authType: 'NONE' });

    // Assert
    expect(saved.functionUrl).toBe(urlConfig.FunctionUrl);
    const added = lambdaMock.commandCalls(AddPermissionCommand).map((call) => call.args[0].input);
    expect(added).toEqual([
      expect.objectContaining({
        StatementId: 'FunctionURLAllowPublicAccess',
        Action: 'lambda:InvokeFunctionUrl',
        Principal: '*',
        FunctionUrlAuthType: 'NONE',
      }),
      expect.objectContaining({
        StatementId: 'FunctionURLAllowInvokeAction',
        Action: 'lambda:InvokeFunction',
        Principal: '*',
        InvokedViaFunctionUrl: true,
      }),
    ]);
  });

  it('should save the CORS settings and turn them off again', async () => {
    // Arrange
    const urlConfig = {
      FunctionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
      AuthType: 'AWS_IAM' as const,
    };
    const cors = {
      allowOrigins: ['https://example.com'],
      allowMethods: ['GET' as const, 'POST' as const],
      allowHeaders: ['x-custom'],
      exposeHeaders: [],
      maxAge: 300,
      allowCredentials: true,
    };
    lambdaMock
      .on(GetFunctionUrlConfigCommand)
      .resolves({ ...urlConfig, Cors: {} })
      .on(UpdateFunctionUrlConfigCommand)
      .resolves(urlConfig);
    lambdaMock.on(GetPolicyCommand).rejects(lambdaNotFound());

    // Act
    const saved = await updateFunctionUrlConfig(context, FUNCTION_NAME, {
      authType: 'AWS_IAM',
      cors,
    });
    await updateFunctionUrlConfig(context, FUNCTION_NAME, { authType: 'AWS_IAM', cors: null });

    // Assert
    const updates = lambdaMock.commandCalls(UpdateFunctionUrlConfigCommand);
    expect(updates[0]?.args[0].input.Cors).toEqual({
      AllowOrigins: ['https://example.com'],
      AllowMethods: ['GET', 'POST'],
      AllowHeaders: ['x-custom'],
      ExposeHeaders: [],
      MaxAge: 300,
      AllowCredentials: true,
    });
    expect(updates[1]?.args[0].input.Cors).toEqual({});
    expect(saved.cors).toBeNull();
  });

  it('should keep an origin that was added elsewhere', async () => {
    // Arrange
    const urlConfig = {
      FunctionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
      AuthType: 'AWS_IAM' as const,
      Cors: { AllowOrigins: ['https://a.example', 'https://elsewhere.example'] },
    };
    lambdaMock.on(GetFunctionUrlConfigCommand).resolves(urlConfig);
    lambdaMock.on(UpdateFunctionUrlConfigCommand).resolves(urlConfig);
    const lists = { allowMethods: [], allowHeaders: [], exposeHeaders: [] };

    // Act
    await updateFunctionUrlConfig(context, FUNCTION_NAME, {
      cors: { allowOrigins: ['https://b.example'] },
      loaded: { cors: { ...lists, allowOrigins: ['https://a.example'] } },
    });

    // Assert
    const [update] = lambdaMock.commandCalls(UpdateFunctionUrlConfigCommand);
    expect(update?.args[0].input.Cors?.AllowOrigins).toEqual([
      'https://elsewhere.example',
      'https://b.example',
    ]);
  });

  it('should store a chosen * alone, once the page showed the entry that it replaces', async () => {
    // Arrange
    const urlConfig = {
      FunctionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
      AuthType: 'AWS_IAM' as const,
      Cors: {
        AllowOrigins: ['https://a.example', 'https://elsewhere.example'],
        AllowMethods: ['GET'],
        AllowHeaders: ['authorization'],
      },
    };
    lambdaMock.on(GetFunctionUrlConfigCommand).resolves(urlConfig);
    lambdaMock.on(UpdateFunctionUrlConfigCommand).resolves(urlConfig);
    const opened = {
      allowOrigins: ['https://a.example'],
      allowMethods: ['GET'],
      allowHeaders: [],
      exposeHeaders: [],
    };
    const cors = {
      allowOrigins: ['*'],
      allowMethods: ['GET' as const, '*' as const],
      allowHeaders: ['*'],
    };

    // Act and assert
    await expect(
      updateFunctionUrlConfig(context, FUNCTION_NAME, { cors, loaded: { cors: opened } }),
    ).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(lambdaMock.commandCalls(UpdateFunctionUrlConfigCommand)).toHaveLength(0);
    await updateFunctionUrlConfig(context, FUNCTION_NAME, {
      cors,
      loaded: { cors: { ...opened, allowOrigins: urlConfig.Cors.AllowOrigins } },
    });
    const [update] = lambdaMock.commandCalls(UpdateFunctionUrlConfigCommand);
    expect(update?.args[0].input.Cors).toMatchObject({
      AllowOrigins: ['*'],
      AllowMethods: ['*'],
      // A * for the headers does not cover Authorization, so the added entry stays
      AllowHeaders: ['authorization', '*'],
    });
  });

  it('should refuse CORS settings once CORS was turned off elsewhere', async () => {
    // Arrange
    const urlConfig = {
      FunctionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
      AuthType: 'AWS_IAM' as const,
      Cors: {},
    };
    lambdaMock.on(GetFunctionUrlConfigCommand).resolves(urlConfig);
    lambdaMock.on(UpdateFunctionUrlConfigCommand).resolves(urlConfig);
    const lists = {
      allowOrigins: ['*'],
      allowMethods: ['*'],
      allowHeaders: [],
      exposeHeaders: [],
    };

    // Act and assert
    await expect(
      updateFunctionUrlConfig(context, FUNCTION_NAME, {
        cors: { maxAge: 60 },
        loaded: { cors: lists },
      }),
    ).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(lambdaMock.commandCalls(UpdateFunctionUrlConfigCommand)).toHaveLength(0);
    await updateFunctionUrlConfig(context, FUNCTION_NAME, {
      cors: { allowOrigins: ['*'], maxAge: 60 },
      loaded: { cors: null },
    });
    expect(lambdaMock.commandCalls(UpdateFunctionUrlConfigCommand)).toHaveLength(1);
  });

  it('should remove both public statements when IAM auth is chosen', async () => {
    // Arrange
    const urlConfig = {
      FunctionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
      AuthType: 'AWS_IAM' as const,
    };
    lambdaMock.on(GetFunctionUrlConfigCommand).resolves(urlConfig);
    lambdaMock.on(UpdateFunctionUrlConfigCommand).resolves(urlConfig);
    lambdaMock.on(RemovePermissionCommand).resolves({});
    lambdaMock.on(GetPolicyCommand).resolves({
      Policy: JSON.stringify({
        Statement: ['FunctionURLAllowPublicAccess', 'FunctionURLAllowInvokeAction'].map((Sid) => ({
          Sid,
          Effect: 'Allow',
          Principal: '*',
          Action: 'lambda:InvokeFunction',
          Resource: 'arn',
        })),
      }),
    });

    // Act
    await updateFunctionUrlConfig(context, FUNCTION_NAME, { authType: 'AWS_IAM' });

    // Assert
    const removed = lambdaMock
      .commandCalls(RemovePermissionCommand)
      .map((call) => call.args[0].input.StatementId);
    expect(removed).toEqual(['FunctionURLAllowPublicAccess', 'FunctionURLAllowInvokeAction']);
  });

  it('should keep every setting that is not in the request, also inside CORS', async () => {
    // Arrange
    const urlConfig = {
      FunctionUrl: 'https://127.0.0.1:9297/_aws/lambda-url/abc/',
      AuthType: 'AWS_IAM' as const,
      InvokeMode: 'RESPONSE_STREAM' as const,
      Cors: {
        AllowOrigins: ['https://set-elsewhere.example'],
        AllowMethods: ['GET'],
        MaxAge: 300,
        AllowCredentials: true,
      },
    };
    lambdaMock.on(GetFunctionUrlConfigCommand).resolves(urlConfig);
    lambdaMock.on(UpdateFunctionUrlConfigCommand).resolves(urlConfig);

    // Act
    await updateFunctionUrlConfig(context, FUNCTION_NAME, {
      cors: { allowHeaders: ['x-custom'], maxAge: null },
    });

    // Assert
    const [update] = lambdaMock.commandCalls(UpdateFunctionUrlConfigCommand);
    expect(update?.args[0].input).toEqual({
      FunctionName: FUNCTION_NAME,
      Cors: {
        AllowOrigins: ['https://set-elsewhere.example'],
        AllowMethods: ['GET'],
        AllowHeaders: ['x-custom'],
        AllowCredentials: true,
      },
    });
    // Without a new auth type, the public statements stay as they are
    expect(lambdaMock.commandCalls(GetPolicyCommand)).toHaveLength(0);
    expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(0);
  });
});
