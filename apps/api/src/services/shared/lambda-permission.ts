import { AddPermissionCommand, type LambdaClient } from '@aws-sdk/client-lambda';

const ARN_SEPARATOR = ':';
/** arn:aws:lambda:<region>:<account>:function:<name>[:<qualifier>] */
const FUNCTION_NAME_ARN_INDEX = 6;
const LAMBDA_ARN_PATTERN =
  /^arn:aws[a-z-]*:lambda:[a-z0-9-]+:\d{12}:function:[A-Za-z0-9_-]+(:[A-Za-z0-9$_-]+)?$/;
const INVOKE_ACTION = 'lambda:InvokeFunction';
const STATEMENT_EXISTS_ERROR = 'ResourceConflictException';

export function isLambdaFunctionArn(value: string): boolean {
  return LAMBDA_ARN_PATTERN.test(value);
}

export function functionNameFromArn(functionArn: string): string {
  return functionArn.split(ARN_SEPARATOR)[FUNCTION_NAME_ARN_INDEX] ?? functionArn;
}

export interface InvokePermission {
  functionArn: string;
  /** The service that invokes the function, for example events.amazonaws.com. */
  principal: string;
  /** The resource the invocations come from: an API, a rule or a topic. */
  sourceArn: string;
  /** One statement per source, so granting again for the same source is a no-op. */
  statementId: string;
}

function isStatementExistsError(error: unknown): boolean {
  return error instanceof Error && error.name === STATEMENT_EXISTS_ERROR;
}

/**
 * Adds a resource-based policy statement that lets a service invoke the function for one source,
 * as the console does when it connects a function to API Gateway, EventBridge or SNS. The
 * emulator does not deliver without it: API Gateway answers 500, and EventBridge and SNS drop
 * the event silently (probed on release 1.0.1111).
 */
export async function grantInvokePermission(
  client: LambdaClient,
  permission: InvokePermission,
): Promise<void> {
  try {
    await client.send(
      new AddPermissionCommand({
        FunctionName: permission.functionArn,
        StatementId: permission.statementId,
        Action: INVOKE_ACTION,
        Principal: permission.principal,
        SourceArn: permission.sourceArn,
      }),
    );
  } catch (error) {
    // The statement ID names the source, so an existing statement already grants what is asked
    if (isStatementExistsError(error)) return;
    throw error;
  }
}
