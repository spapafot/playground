import { type LambdaClient, RemovePermissionCommand } from '@aws-sdk/client-lambda';
import { grantInvokePermission } from '../../shared/lambda-permission.js';

const LOAD_BALANCING_PRINCIPAL = 'elasticloadbalancing.amazonaws.com';

/** The statement ID the console uses: one per target group, so a second register finds it. */
function statementId(targetGroupArn: string): string {
  const resource = targetGroupArn.split(':').at(-1) ?? '';
  return `AWS-ALB_Invoke-${resource.replaceAll('/', '-')}`;
}

/**
 * Lets a target group invoke a function; without it RegisterTargets answers AccessDenied.
 * Answers false when the function had the permission already.
 */
export function grantTargetInvoke(
  client: LambdaClient,
  functionArn: string,
  targetGroupArn: string,
): Promise<boolean> {
  return grantInvokePermission(client, {
    functionArn,
    principal: LOAD_BALANCING_PRINCIPAL,
    sourceArn: targetGroupArn,
    statementId: statementId(targetGroupArn),
  });
}

export async function revokeTargetInvoke(
  client: LambdaClient,
  functionArn: string,
  targetGroupArn: string,
): Promise<void> {
  await client.send(
    new RemovePermissionCommand({
      FunctionName: functionArn,
      StatementId: statementId(targetGroupArn),
    }),
  );
}
