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
  await grantToRole(context, roleArn, grant);
}

export async function grantToRole(
  context: LambdaContext,
  roleArn: string,
  grant: RoleGrant,
): Promise<void> {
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

/** What Lambda does in a VPC for the function, as in AWSLambdaVPCAccessExecutionRole. */
export const VPC_ACCESS_GRANT: RoleGrant = {
  purpose: 'LambdaVpcAccess',
  actions: [
    'ec2:CreateNetworkInterface',
    'ec2:DescribeNetworkInterfaces',
    'ec2:DescribeSubnets',
    'ec2:DeleteNetworkInterface',
    'ec2:AssignPrivateIpAddresses',
    'ec2:UnassignPrivateIpAddresses',
  ],
  resources: ['*'],
};

/** What a durable function does to save and resume its steps. */
export const DURABLE_EXECUTION_GRANT: RoleGrant = {
  purpose: 'LambdaDurableExecution',
  actions: ['lambda:CheckpointDurableExecution', 'lambda:GetDurableExecutionState'],
  resources: ['*'],
};

export function grantVpcAccess(context: LambdaContext, functionName: string): Promise<void> {
  return grantToExecutionRole(context, functionName, VPC_ACCESS_GRANT);
}
