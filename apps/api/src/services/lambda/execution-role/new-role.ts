import {
  AttachRolePolicyCommand,
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  DetachRolePolicyCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { z } from 'zod';
import type { LambdaContext } from '../lambda-context.js';
import { defaultRoleName, LAMBDA_TRUST_POLICY } from './basic-execution-role.js';

const INLINE_POLICY_NAME = 'LambdaAccess';
const SERVICE_ROLE_PATH = '/service-role/';

export const roleArnSchema = z.string().startsWith('arn:', 'Enter a role ARN');
export const roleChoiceSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('create') }),
  z.object({ type: z.literal('existing'), roleArn: roleArnSchema }),
]);

export type RoleChoice = z.infer<typeof roleChoiceSchema>;

/** What the role of "Create a new role" gets: an AWS managed policy or its own statements. */
export interface NewRole {
  /** The name is "<resource name>-role-<random>", as for the functions. */
  resourceName: string;
  managedPolicyArn?: string;
  statements?: { actions: string[]; resources: string[] }[];
}

async function createRole(context: LambdaContext, newRole: NewRole) {
  const iam = context.iam();
  const roleName = defaultRoleName(newRole.resourceName);
  const { Role: role } = await iam.send(
    new CreateRoleCommand({
      RoleName: roleName,
      Path: SERVICE_ROLE_PATH,
      AssumeRolePolicyDocument: LAMBDA_TRUST_POLICY,
    }),
  );
  if (newRole.managedPolicyArn) {
    await iam.send(
      new AttachRolePolicyCommand({ RoleName: roleName, PolicyArn: newRole.managedPolicyArn }),
    );
  }
  if (newRole.statements) {
    await iam.send(
      new PutRolePolicyCommand({
        RoleName: roleName,
        PolicyName: INLINE_POLICY_NAME,
        PolicyDocument: JSON.stringify({
          Version: '2012-10-17',
          Statement: newRole.statements.map(({ actions, resources }) => ({
            Effect: 'Allow',
            Action: actions,
            Resource: resources,
          })),
        }),
      }),
    );
  }
  return { roleName, roleArn: role?.Arn ?? '' };
}

async function deleteRole(
  context: LambdaContext,
  roleName: string,
  { managedPolicyArn, statements }: NewRole,
): Promise<void> {
  const iam = context.iam();
  if (managedPolicyArn) {
    await iam.send(
      new DetachRolePolicyCommand({ RoleName: roleName, PolicyArn: managedPolicyArn }),
    );
  }
  if (statements) {
    await iam.send(
      new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: INLINE_POLICY_NAME }),
    );
  }
  await iam.send(new DeleteRoleCommand({ RoleName: roleName }));
}

/** Runs a create call with the chosen role; a new role does not outlive a failed call. */
export async function withRole<Result>(
  context: LambdaContext,
  choice: RoleChoice,
  newRole: NewRole,
  create: (roleArn: string) => Promise<Result>,
): Promise<Result> {
  if (choice.type === 'existing') return create(choice.roleArn);
  const { roleName, roleArn } = await createRole(context, newRole);
  try {
    return await create(roleArn);
  } catch (error) {
    // Best effort: the original error matters more than a failed clean-up
    await deleteRole(context, roleName, newRole).catch(() => undefined);
    throw error;
  }
}
