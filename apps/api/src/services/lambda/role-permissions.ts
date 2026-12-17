import { createHash } from 'node:crypto';
import { PutRolePolicyCommand } from '@aws-sdk/client-iam';
import { getConfiguration } from './lambda-common.js';
import type { LambdaContext } from './lambda-context.js';

const POLICY_HASH_LENGTH = 12;

export interface RoleGrant {
  /** Starts the inline policy's name, for example "LambdaDestination". */
  purpose: string;
  actions: string[];
  resources: string[];
}

/**
 * Lets a function's execution role make the given calls, as the console's "Add required
 * permissions" does. The policy name holds a hash of the resources, so granting the same again
 * replaces the policy instead of adding another one.
 */
export async function grantToExecutionRole(
  context: LambdaContext,
  functionName: string,
  grant: RoleGrant,
): Promise<void> {
  const { Role: roleArn = '' } = await getConfiguration(context, functionName);
  const hash = createHash('sha256')
    .update(grant.resources.join(' '))
    .digest('hex')
    .slice(0, POLICY_HASH_LENGTH);
  await context.iam().send(
    new PutRolePolicyCommand({
      RoleName: roleArn.slice(roleArn.lastIndexOf('/') + 1),
      PolicyName: `${grant.purpose}-${hash}`,
      PolicyDocument: JSON.stringify({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Action: grant.actions, Resource: grant.resources }],
      }),
    }),
  );
}
