import { AddPermissionCommand, type LambdaClient } from '@aws-sdk/client-lambda';

const ARN_SEPARATOR = ':';
/** arn:aws:lambda:<region>:<account>:function:<name>[:<qualifier>] */
const REGION_ARN_INDEX = 3;
const ACCOUNT_ARN_INDEX = 4;
const FUNCTION_NAME_ARN_INDEX = 6;
const LAMBDA_ARN_PATTERN =
  /^arn:aws[a-z-]*:lambda:[a-z0-9-]+:\d{12}:function:[A-Za-z0-9_-]+(:[A-Za-z0-9$_-]+)?$/;
const API_GATEWAY_PRINCIPAL = 'apigateway.amazonaws.com';
const STATEMENT_ID_PREFIX = 'playground-apigateway';
const STATEMENT_EXISTS_ERROR = 'ResourceConflictException';

export function isLambdaFunctionArn(value: string): boolean {
  return LAMBDA_ARN_PATTERN.test(value);
}

export function functionNameFromArn(functionArn: string): string {
  return functionArn.split(ARN_SEPARATOR)[FUNCTION_NAME_ARN_INDEX] ?? functionArn;
}

/** The execute-api ARN that covers every stage, method and path of an API. */
export function executeApiSourceArn(functionArn: string, apiId: string): string {
  const parts = functionArn.split(ARN_SEPARATOR);
  const region = parts[REGION_ARN_INDEX] ?? '';
  const account = parts[ACCOUNT_ARN_INDEX] ?? '';
  return `arn:aws:execute-api:${region}:${account}:${apiId}/*`;
}

export function invokePermissionStatementId(apiId: string): string {
  return `${STATEMENT_ID_PREFIX}-${apiId}`;
}

function isStatementExistsError(error: unknown): boolean {
  return error instanceof Error && error.name === STATEMENT_EXISTS_ERROR;
}

/**
 * Lets API Gateway invoke the function for one API, as the console does when it attaches a
 * Lambda integration. The emulator answers 500 for a Lambda route without this permission.
 */
export async function grantInvokePermission(
  client: LambdaClient,
  functionArn: string,
  apiId: string,
): Promise<void> {
  try {
    await client.send(
      new AddPermissionCommand({
        FunctionName: functionArn,
        StatementId: invokePermissionStatementId(apiId),
        Action: 'lambda:InvokeFunction',
        Principal: API_GATEWAY_PRINCIPAL,
        SourceArn: executeApiSourceArn(functionArn, apiId),
      }),
    );
  } catch (error) {
    // One statement per API covers every integration of that API with this function, so an
    // existing statement already grants what is asked
    if (isStatementExistsError(error)) return;
    throw error;
  }
}
