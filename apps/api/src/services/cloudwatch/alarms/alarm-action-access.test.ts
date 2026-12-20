import {
  AddPermissionCommand,
  LambdaClient,
  RemovePermissionCommand,
} from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ALARM_LAMBDA_PRINCIPAL,
  alarmArnBesideFunction,
  alarmStatementId,
  createAlarmActionAccess,
} from './alarm-action-access.js';

const ALARM_NAME = 'orders/latency high';
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:on-alarm';
const OTHER_FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:other';
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:alerts';

const lambdaMock = mockClient(LambdaClient);
const access = createAlarmActionAccess(() => new LambdaClient({ region: 'us-east-1' }));

function conflictError(): Error {
  const error = new Error('The statement id already exists');
  error.name = 'ResourceConflictException';
  return error;
}

describe('alarm action access', () => {
  beforeEach(() => {
    lambdaMock.reset();
  });

  it('should name the alarm ARN in the function Region and account', () => {
    expect(alarmArnBesideFunction(ALARM_NAME, FUNCTION_ARN)).toBe(
      `arn:aws:cloudwatch:us-east-1:000000000000:alarm:${ALARM_NAME}`,
    );
  });

  it('should allow the alarm principal on each function once and skip other actions', async () => {
    // Arrange
    lambdaMock.on(AddPermissionCommand).resolves({});

    // Act
    await access.allowLambdaActions(ALARM_NAME, [FUNCTION_ARN, TOPIC_ARN, FUNCTION_ARN]);

    // Assert
    const calls = lambdaMock.commandCalls(AddPermissionCommand);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.args[0].input).toEqual({
      FunctionName: FUNCTION_ARN,
      StatementId: alarmStatementId(ALARM_NAME),
      Action: 'lambda:InvokeFunction',
      Principal: ALARM_LAMBDA_PRINCIPAL,
      SourceArn: alarmArnBesideFunction(ALARM_NAME, FUNCTION_ARN),
    });
  });

  it('should keep an existing statement and undo only what it added', async () => {
    // Arrange
    lambdaMock
      .on(AddPermissionCommand, { FunctionName: FUNCTION_ARN })
      .rejects(conflictError())
      .on(AddPermissionCommand, { FunctionName: OTHER_FUNCTION_ARN })
      .resolves({});
    lambdaMock.on(RemovePermissionCommand).resolves({});

    // Act
    const undo = await access.allowLambdaActions(ALARM_NAME, [FUNCTION_ARN, OTHER_FUNCTION_ARN]);
    await undo();

    // Assert
    const removed = lambdaMock.commandCalls(RemovePermissionCommand);
    expect(removed.map((call) => call.args[0].input.FunctionName)).toEqual([OTHER_FUNCTION_ARN]);
  });

  it('should remove the statements it added when a later grant fails', async () => {
    // Arrange
    lambdaMock
      .on(AddPermissionCommand, { FunctionName: FUNCTION_ARN })
      .resolves({})
      .on(AddPermissionCommand, { FunctionName: OTHER_FUNCTION_ARN })
      .rejects(new Error('Function not found'));
    lambdaMock.on(RemovePermissionCommand).resolves({});

    // Act
    const granting = access.allowLambdaActions(ALARM_NAME, [FUNCTION_ARN, OTHER_FUNCTION_ARN]);

    // Assert
    await expect(granting).rejects.toThrow('Function not found');
    const removed = lambdaMock.commandCalls(RemovePermissionCommand);
    expect(removed.map((call) => call.args[0].input.FunctionName)).toEqual([FUNCTION_ARN]);
  });

  it('should remove only its own statement from each function, once, and ignore failures', async () => {
    // Arrange: the other function was deleted since
    lambdaMock
      .on(RemovePermissionCommand, { FunctionName: OTHER_FUNCTION_ARN })
      .rejects(Object.assign(new Error('gone'), { name: 'ResourceNotFoundException' }))
      .on(RemovePermissionCommand, { FunctionName: FUNCTION_ARN })
      .resolves({});

    // Act
    await access.removeLambdaAccess(ALARM_NAME, [
      FUNCTION_ARN,
      TOPIC_ARN,
      OTHER_FUNCTION_ARN,
      FUNCTION_ARN,
    ]);

    // Assert
    expect(
      lambdaMock.commandCalls(RemovePermissionCommand).map((call) => call.args[0].input),
    ).toEqual([
      { FunctionName: FUNCTION_ARN, StatementId: alarmStatementId(ALARM_NAME) },
      { FunctionName: OTHER_FUNCTION_ARN, StatementId: alarmStatementId(ALARM_NAME) },
    ]);
  });
});
