import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  executeApiSourceArn,
  functionNameFromArn,
  grantInvokePermission,
  invokePermissionStatementId,
  isLambdaFunctionArn,
} from './lambda-permission.js';

const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:my-function';
const API_ID = 'a1b2c3d4e5';

const lambdaMock = mockClient(LambdaClient);
const client = new LambdaClient({ region: 'us-east-1' });

function awsError(name: string, httpStatusCode: number): Error {
  return Object.assign(new Error(`${name} message`), { name, $metadata: { httpStatusCode } });
}

describe('isLambdaFunctionArn', () => {
  it.each([
    ['an unqualified function ARN', FUNCTION_ARN],
    ['an ARN with a version', `${FUNCTION_ARN}:1`],
    ['an ARN with an alias', `${FUNCTION_ARN}:live`],
    ['an ARN with $LATEST', `${FUNCTION_ARN}:$LATEST`],
  ])('should accept %s', (_case, value) => {
    expect(isLambdaFunctionArn(value)).toBe(true);
  });

  it.each([
    ['a bare function name', 'my-function'],
    ['an ARN of another service', 'arn:aws:sqs:us-east-1:000000000000:queue'],
    ['an ARN with a short account ID', 'arn:aws:lambda:us-east-1:123:function:my-function'],
    ['an ARN with a blank in the name', 'arn:aws:lambda:us-east-1:000000000000:function:my fn'],
  ])('should refuse %s', (_case, value) => {
    expect(isLambdaFunctionArn(value)).toBe(false);
  });
});

describe('Lambda ARN helpers', () => {
  it('should take the function name from the ARN without its qualifier', () => {
    expect(functionNameFromArn(`${FUNCTION_ARN}:live`)).toBe('my-function');
  });

  it('should build an execute-api ARN covering every stage, method and path of the API', () => {
    expect(executeApiSourceArn(FUNCTION_ARN, API_ID)).toBe(
      `arn:aws:execute-api:us-east-1:000000000000:${API_ID}/*`,
    );
  });

  it('should name the statement after the API', () => {
    expect(invokePermissionStatementId(API_ID)).toBe(`playground-apigateway-${API_ID}`);
  });
});

describe('grantInvokePermission', () => {
  beforeEach(() => {
    lambdaMock.reset();
  });

  it('should allow apigateway.amazonaws.com to invoke the function for the API', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).resolves({});

    // Act
    await grantInvokePermission(client, FUNCTION_ARN, API_ID);

    // Assert
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toEqual({
      FunctionName: FUNCTION_ARN,
      StatementId: `playground-apigateway-${API_ID}`,
      Action: 'lambda:InvokeFunction',
      Principal: 'apigateway.amazonaws.com',
      SourceArn: `arn:aws:execute-api:us-east-1:000000000000:${API_ID}/*`,
    });
  });

  it('should succeed when the statement for the API already exists', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).rejects(awsError('ResourceConflictException', 409));

    // Act
    const result = grantInvokePermission(client, FUNCTION_ARN, API_ID);

    // Assert
    await expect(result).resolves.toBeUndefined();
  });

  it('should rethrow any other error, such as a missing function', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).rejects(awsError('ResourceNotFoundException', 404));

    // Act
    const result = grantInvokePermission(client, FUNCTION_ARN, API_ID);

    // Assert
    await expect(result).rejects.toMatchObject({ name: 'ResourceNotFoundException' });
  });
});
