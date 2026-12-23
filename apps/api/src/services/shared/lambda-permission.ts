import { createHash } from 'node:crypto';
import { AddPermissionCommand, type LambdaClient } from '@aws-sdk/client-lambda';

const ARN_SEPARATOR = ':';
/** arn:aws:lambda:<region>:<account>:function:<name>[:<qualifier>] */
const FUNCTION_NAME_ARN_INDEX = 6;
const LAMBDA_ARN_PATTERN =
  /^arn:aws[a-z-]*:lambda:[a-z0-9-]+:\d{12}:function:[A-Za-z0-9_-]+(:[A-Za-z0-9$_-]+)?$/;
const INVOKE_ACTION = 'lambda:InvokeFunction';
const STATEMENT_EXISTS_ERROR = 'ResourceConflictException';
const MAX_STATEMENT_ID_LENGTH = 100;
// AddPermission refuses dots too (probed on emulator release 1.0.1111, as in the AWS API)
const STATEMENT_ID_INVALID_CHARACTERS = /[^A-Za-z0-9_-]/g;
const STATEMENT_ID_HASH_LENGTH = 8;

export function isLambdaFunctionArn(value: string): boolean {
  return LAMBDA_ARN_PATTERN.test(value);
}

export function functionNameFromArn(functionArn: string): string {
  return functionArn.split(ARN_SEPARATOR)[FUNCTION_NAME_ARN_INDEX] ?? functionArn;
}

/**
 * Lambda statement IDs take only letters, digits, "-" and "_", up to 100 characters, while the
 * names they are built from (rules, buses, targets, topics) may hold dots and run longer. An ID
 * outside those rules is cleaned and shortened, and ends in a hash of the original, so the same
 * source always gets the same ID and two sources never share one.
 */
export function lambdaStatementId(statementId: string): string {
  const cleaned = statementId.replace(STATEMENT_ID_INVALID_CHARACTERS, '_');
  if (cleaned === statementId && statementId.length <= MAX_STATEMENT_ID_LENGTH) {
    return statementId;
  }
  const hash = createHash('sha256')
    .update(statementId)
    .digest('hex')
    .slice(0, STATEMENT_ID_HASH_LENGTH);
  const prefixLength = MAX_STATEMENT_ID_LENGTH - STATEMENT_ID_HASH_LENGTH - 1;
  return `${cleaned.slice(0, prefixLength)}_${hash}`;
}

export interface InvokePermission {
  functionArn: string;
  /** The service that invokes the function, for example events.amazonaws.com. */
  principal: string;
  /** The resource the invocations come from: an API, a rule or a topic. */
  sourceArn: string;
  /**
   * One statement per source, so granting again for the same source is a no-op. Build it with
   * lambdaStatementId when it comes from resource names.
   */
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
 *
 * Answers whether it added the statement, so a caller that fails afterwards takes back only that.
 */
export async function grantInvokePermission(
  client: LambdaClient,
  permission: InvokePermission,
): Promise<boolean> {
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
    return true;
  } catch (error) {
    // The statement ID names the source, so an existing statement already grants what is asked
    if (isStatementExistsError(error)) return false;
    throw error;
  }
}
