import {
  AddPermissionCommand,
  type LambdaClient,
  RemovePermissionCommand,
  ResourceConflictException,
} from '@aws-sdk/client-lambda';

const LOAD_BALANCING_PRINCIPAL = 'elasticloadbalancing.amazonaws.com';
const INVOKE_ACTION = 'lambda:InvokeFunction';

/** The statement ID the console uses: one per target group, so a second register finds it. */
function statementId(targetGroupArn: string): string {
  const resource = targetGroupArn.split(':').at(-1) ?? '';
  return `AWS-ALB_Invoke-${resource.replaceAll('/', '-')}`;
}

/**
 * Lets a target group invoke a function; without it RegisterTargets answers AccessDenied.
 * Returns false when the function had the permission already.
 */
export async function grantInvoke(
  client: LambdaClient,
  functionArn: string,
  targetGroupArn: string,
): Promise<boolean> {
  try {
    await client.send(
      new AddPermissionCommand({
        FunctionName: functionArn,
        StatementId: statementId(targetGroupArn),
        Action: INVOKE_ACTION,
        Principal: LOAD_BALANCING_PRINCIPAL,
        SourceArn: targetGroupArn,
      }),
    );
    return true;
  } catch (error) {
    if (error instanceof ResourceConflictException) return false;
    throw error;
  }
}

export async function revokeInvoke(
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
