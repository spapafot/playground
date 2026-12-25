import type { LambdaClient } from '@aws-sdk/client-lambda';
import { grantInvokePermission } from '../shared/lambda-permission.js';

const ARN_SEPARATOR = ':';
/** arn:aws:lambda:<region>:<account>:function:<name>[:<qualifier>] */
const REGION_ARN_INDEX = 3;
const ACCOUNT_ARN_INDEX = 4;
const API_GATEWAY_PRINCIPAL = 'apigateway.amazonaws.com';
const STATEMENT_ID_PREFIX = 'playground-apigateway';
const STAGE_VARIABLE_PATTERN = /\$\{stageVariables\.[\w-]+\}/;

/** Each stage calls its own function, such as function:${stageVariables.name}. */
export function hasStageVariable(functionArn: string): boolean {
  return STAGE_VARIABLE_PATTERN.test(functionArn);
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

/**
 * Lets API Gateway invoke the function for one API, as the console does when it attaches a
 * Lambda integration. One statement per API covers every integration of that API. With a stage
 * variable the function is not known, so AWS leaves its permission to the user.
 */
export async function grantApiInvokePermission(
  client: LambdaClient,
  functionArn: string,
  apiId: string,
): Promise<void> {
  if (hasStageVariable(functionArn)) return;
  await grantInvokePermission(client, {
    functionArn,
    principal: API_GATEWAY_PRINCIPAL,
    sourceArn: executeApiSourceArn(functionArn, apiId),
    statementId: invokePermissionStatementId(apiId),
  });
}
