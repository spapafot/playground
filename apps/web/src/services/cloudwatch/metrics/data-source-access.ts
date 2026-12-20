import { lambdaApi } from '../../lambda/lambda-api';

/** The service CloudWatch invokes Lambda data sources as. */
export const DATA_SOURCE_PRINCIPAL = 'lambda.datasource.cloudwatch.amazonaws.com';
export const DATA_SOURCE_STATEMENT_ID = 'playground-cloudwatch-data-source';
const INVOKE_ACTION = 'lambda:InvokeFunction';

/**
 * Lets CloudWatch query the function: without a policy statement for its data source principal,
 * every query answers "Access denied". Answers true when Playground added the statement.
 */
export async function allowDataSourceQueries(functionName: string): Promise<boolean> {
  const policy = await lambdaApi.getPolicy(functionName);
  const isAllowed = policy.statements.some(
    (statement) =>
      statement.effect === 'Allow' &&
      statement.principal === DATA_SOURCE_PRINCIPAL &&
      statement.condition === null,
  );
  if (isAllowed) return false;
  await lambdaApi.addPolicyStatement(functionName, {
    statementId: DATA_SOURCE_STATEMENT_ID,
    principal: DATA_SOURCE_PRINCIPAL,
    action: INVOKE_ACTION,
  });
  return true;
}
