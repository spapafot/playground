import {
  AddPermissionCommand,
  type LambdaClient,
  RemovePermissionCommand,
} from '@aws-sdk/client-lambda';
import { isLambdaFunctionArn, lambdaStatementId } from '../../shared/lambda-permission.js';

/** The principal CloudWatch invokes a function alarm action as, which the function must allow. */
export const ALARM_LAMBDA_PRINCIPAL = 'lambda.alarms.cloudwatch.amazonaws.com';
const INVOKE_ACTION = 'lambda:InvokeFunction';
const STATEMENT_EXISTS_ERROR = 'ResourceConflictException';
const STATEMENT_ID_PREFIX = 'cloudwatch-alarm-';

export interface AlarmActionAccess {
  /**
   * Lets the alarm invoke each Lambda function among its actions, as the console does when it
   * adds a Lambda action. Answers an undo that removes the statements this call added, for a put
   * that fails afterwards. The emulator invokes nothing without the statement.
   */
  allowLambdaActions(alarmName: string, actions: readonly string[]): Promise<Undo>;
  /**
   * Removes the statement allowLambdaActions added from each Lambda function among these
   * actions, for an alarm that is deleted or no longer invokes them. Only Playground's own
   * statement goes: its ID names the alarm, so no other alarm or service uses it.
   */
  removeLambdaAccess(alarmName: string, actions: readonly string[]): Promise<void>;
}

export type Undo = () => Promise<void>;

function isStatementExistsError(error: unknown): boolean {
  return error instanceof Error && error.name === STATEMENT_EXISTS_ERROR;
}

export function alarmStatementId(alarmName: string): string {
  return lambdaStatementId(`${STATEMENT_ID_PREFIX}${alarmName}`);
}

const ARN_SEPARATOR = ':';
const ARN_REGION_INDEX = 3;
const ARN_ACCOUNT_INDEX = 4;

/**
 * The ARN the alarm has (or will have) in the function's Region and account. The emulator
 * refuses actions in another Region, so the function's ARN names the alarm's Region and account
 * before the alarm exists.
 */
export function alarmArnBesideFunction(alarmName: string, functionArn: string): string {
  const parts = functionArn.split(ARN_SEPARATOR);
  const region = parts[ARN_REGION_INDEX] ?? '';
  const accountId = parts[ARN_ACCOUNT_INDEX] ?? '';
  return `arn:aws:cloudwatch:${region}:${accountId}:alarm:${alarmName}`;
}

export function createAlarmActionAccess(getLambdaClient: () => LambdaClient): AlarmActionAccess {
  async function removeStatements(functionArns: readonly string[], statementId: string) {
    for (const functionArn of functionArns) {
      await getLambdaClient()
        .send(new RemovePermissionCommand({ FunctionName: functionArn, StatementId: statementId }))
        .catch(() => undefined);
    }
  }

  async function allowLambdaActions(alarmName: string, actions: readonly string[]): Promise<Undo> {
    const functionArns = [...new Set(actions.filter(isLambdaFunctionArn))];
    const statementId = alarmStatementId(alarmName);
    const added: string[] = [];
    try {
      for (const functionArn of functionArns) {
        try {
          await getLambdaClient().send(
            new AddPermissionCommand({
              FunctionName: functionArn,
              StatementId: statementId,
              Action: INVOKE_ACTION,
              Principal: ALARM_LAMBDA_PRINCIPAL,
              SourceArn: alarmArnBesideFunction(alarmName, functionArn),
            }),
          );
          added.push(functionArn);
        } catch (error) {
          // The statement ID names the alarm, so an existing one already grants what is asked
          if (!isStatementExistsError(error)) throw error;
        }
      }
    } catch (error) {
      await removeStatements(added, statementId);
      throw error;
    }
    return () => removeStatements(added, statementId);
  }

  async function removeLambdaAccess(alarmName: string, actions: readonly string[]): Promise<void> {
    // A function deleted since, or a statement removed by hand, needs nothing more
    await removeStatements(
      [...new Set(actions.filter(isLambdaFunctionArn))],
      alarmStatementId(alarmName),
    );
  }

  return { allowLambdaActions, removeLambdaAccess };
}

/** For tests and callers without Lambda actions: grants nothing. */
export const NO_ACTION_ACCESS: AlarmActionAccess = {
  allowLambdaActions: () => Promise.resolve(() => Promise.resolve()),
  removeLambdaAccess: () => Promise.resolve(),
};
