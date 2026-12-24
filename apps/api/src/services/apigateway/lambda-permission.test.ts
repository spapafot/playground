import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  executeApiSourceArn,
  grantApiInvokePermission,
  invokePermissionStatementId,
} from './lambda-permission.js';

const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:my-function';
const API_ID = 'a1b2c3d4e5';

const lambdaMock = mockClient(LambdaClient);
const client = new LambdaClient({ region: 'us-east-1' });

describe('API Gateway invoke permission', () => {
  beforeEach(() => {
    lambdaMock.reset();
  });

  it('should build an execute-api ARN covering every stage, method and path of the API', () => {
    expect(executeApiSourceArn(FUNCTION_ARN, API_ID)).toBe(
      `arn:aws:execute-api:us-east-1:000000000000:${API_ID}/*`,
    );
  });

  it('should name the statement after the API', () => {
    expect(invokePermissionStatementId(API_ID)).toBe(`playground-apigateway-${API_ID}`);
  });

  it('should add no permission to a function that depends on the stage', async () => {
    // Act
    await grantApiInvokePermission(
      client,
      'arn:aws:lambda:us-east-1:000000000000:function:${stageVariables.fn}',
      API_ID,
    );

    // Assert
    expect(lambdaMock.commandCalls(AddPermissionCommand)).toHaveLength(0);
  });

  it('should allow apigateway.amazonaws.com to invoke the function for the API', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).resolves({});

    // Act
    await grantApiInvokePermission(client, FUNCTION_ARN, API_ID);

    // Assert
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toEqual({
      FunctionName: FUNCTION_ARN,
      StatementId: `playground-apigateway-${API_ID}`,
      Action: 'lambda:InvokeFunction',
      Principal: 'apigateway.amazonaws.com',
      SourceArn: `arn:aws:execute-api:us-east-1:000000000000:${API_ID}/*`,
    });
  });
});
