import {
  DeleteResourcePolicyCommand,
  GetResourcePolicyCommand,
  PutResourcePolicyCommand,
} from '@aws-sdk/client-lambda-web';
import type { LambdaContext } from '../lambda-context.js';

const HTTP_NOT_FOUND = 404;

function isNotFound(error: unknown): boolean {
  const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
  return status === HTTP_NOT_FOUND;
}

/** The function's resource-based policy as JSON text, or null when it has none. */
export async function getWebResourcePolicy(
  context: LambdaContext,
  functionArn: string,
): Promise<string | null> {
  try {
    const { policy } = await context
      .lambdaWeb()
      .send(new GetResourcePolicyCommand({ resourceArn: functionArn }));
    return policy ?? null;
  } catch (error) {
    // "The function does not have a policy." is the normal state of a new function
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function putWebResourcePolicy(
  context: LambdaContext,
  functionArn: string,
  policy: string,
): Promise<void> {
  await context
    .lambdaWeb()
    .send(new PutResourcePolicyCommand({ resourceArn: functionArn, policy }));
}

export async function deleteWebResourcePolicy(
  context: LambdaContext,
  functionArn: string,
): Promise<void> {
  await context.lambdaWeb().send(new DeleteResourcePolicyCommand({ resourceArn: functionArn }));
}
