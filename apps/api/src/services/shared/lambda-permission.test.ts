import { AddPermissionCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  functionNameFromArn,
  grantInvokePermission,
  isLambdaFunctionArn,
  lambdaStatementId,
} from './lambda-permission.js';

const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:my-function';
const RULE_ARN = 'arn:aws:events:us-east-1:000000000000:rule/orders';
const PERMISSION = {
  functionArn: FUNCTION_ARN,
  principal: 'events.amazonaws.com',
  sourceArn: RULE_ARN,
  statementId: 'playground-events-orders',
};

const LAMBDA_STATEMENT_ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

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
});

describe('lambdaStatementId', () => {
  it('should keep a statement ID that Lambda accepts as it is', () => {
    // Act
    const id = lambdaStatementId('AWSEvents_orders-bus_order-created_Target1');

    // Assert
    expect(id).toBe('AWSEvents_orders-bus_order-created_Target1');
  });

  it('should replace dots and tell apart names that differ only in them', () => {
    // Act
    const dotted = lambdaStatementId('AWSEvents_order.created_Target1');
    const underscored = lambdaStatementId('AWSEvents_order_created_Target1');

    // Assert
    expect(dotted).toMatch(LAMBDA_STATEMENT_ID_PATTERN);
    expect(dotted).toMatch(/^AWSEvents_order_created_Target1_[0-9a-f]{8}$/);
    expect(dotted).not.toBe(underscored);
  });

  it('should shorten a long statement ID the same way every time', () => {
    // Arrange
    const longId = `AWSEvents_${'b'.repeat(120)}_${'r'.repeat(64)}_Target1`;

    // Act
    const first = lambdaStatementId(longId);
    const second = lambdaStatementId(longId);

    // Assert
    expect(first).toMatch(LAMBDA_STATEMENT_ID_PATTERN);
    expect(first).toHaveLength(100);
    expect(first).toBe(second);
    expect(lambdaStatementId(`${longId}2`)).not.toBe(first);
  });
});

describe('grantInvokePermission', () => {
  beforeEach(() => {
    lambdaMock.reset();
  });

  it('should allow the principal to invoke the function for the source', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).resolves({});

    // Act
    const isAdded = await grantInvokePermission(client, PERMISSION);

    // Assert
    expect(isAdded).toBe(true);
    expect(lambdaMock.commandCalls(AddPermissionCommand)[0]?.args[0].input).toEqual({
      FunctionName: FUNCTION_ARN,
      StatementId: 'playground-events-orders',
      Action: 'lambda:InvokeFunction',
      Principal: 'events.amazonaws.com',
      SourceArn: RULE_ARN,
    });
  });

  it('should answer that it added nothing when the statement already exists', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).rejects(awsError('ResourceConflictException', 409));

    // Act
    const result = grantInvokePermission(client, PERMISSION);

    // Assert
    await expect(result).resolves.toBe(false);
  });

  it('should rethrow any other error, such as a missing function', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).rejects(awsError('ResourceNotFoundException', 404));

    // Act
    const result = grantInvokePermission(client, PERMISSION);

    // Assert
    await expect(result).rejects.toMatchObject({ name: 'ResourceNotFoundException' });
  });
});
