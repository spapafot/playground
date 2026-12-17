import { randomBytes, randomUUID } from 'node:crypto';
import {
  AttachRolePolicyCommand,
  CreatePolicyCommand,
  CreateRoleCommand,
  DeletePolicyCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  DetachRolePolicyCommand,
  type IAMClient,
  ListRolePoliciesCommand,
} from '@aws-sdk/client-iam';

const MAX_ROLE_NAME_LENGTH = 64;
const ROLE_SUFFIX_LENGTH = 8;
const ROLE_NAME_INFIX = '-role-';
const SERVICE_ROLE_PATH = '/service-role/';
const POLICY_NAME_PREFIX = 'AWSLambdaBasicExecutionRole-';
const ROLE_ARN_ACCOUNT_INDEX = 4;
const SUFFIX_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

export const LAMBDA_TRUST_POLICY = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Principal: { Service: 'lambda.amazonaws.com' },
      Action: 'sts:AssumeRole',
    },
  ],
});

/** The console's default role name: "<function name>-role-<8 random characters>". */
export function defaultRoleName(functionName: string): string {
  const suffix = Array.from(
    randomBytes(ROLE_SUFFIX_LENGTH),
    (byte) => SUFFIX_ALPHABET[byte % SUFFIX_ALPHABET.length],
  ).join('');
  const maxPrefixLength = MAX_ROLE_NAME_LENGTH - ROLE_NAME_INFIX.length - ROLE_SUFFIX_LENGTH;
  return `${functionName.slice(0, maxPrefixLength)}${ROLE_NAME_INFIX}${suffix}`;
}

/**
 * The policy the console attaches to a new role: it lets the function create its log group and
 * write to it. The emulator only forwards function output to CloudWatch Logs when the role
 * allows these actions.
 */
export function basicExecutionPolicy(region: string, accountId: string, functionName: string) {
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Action: 'logs:CreateLogGroup',
        Resource: `arn:aws:logs:${region}:${accountId}:*`,
      },
      {
        Effect: 'Allow',
        Action: ['logs:CreateLogStream', 'logs:PutLogEvents'],
        Resource: [`arn:aws:logs:${region}:${accountId}:log-group:/aws/lambda/${functionName}:*`],
      },
    ],
  });
}

export interface CreatedExecutionRole {
  roleName: string;
  roleArn: string;
  policyArn: string;
}

function accountIdFromArn(arn: string): string {
  return arn.split(':')[ROLE_ARN_ACCOUNT_INDEX] ?? '';
}

/** Mirrors "Create a new role with basic Lambda permissions". */
export async function createBasicExecutionRole(
  client: IAMClient,
  region: string,
  functionName: string,
): Promise<CreatedExecutionRole> {
  const roleName = defaultRoleName(functionName);
  const { Role: role } = await client.send(
    new CreateRoleCommand({
      RoleName: roleName,
      Path: SERVICE_ROLE_PATH,
      AssumeRolePolicyDocument: LAMBDA_TRUST_POLICY,
    }),
  );
  const roleArn = role?.Arn ?? '';
  let policyArn: string | undefined;
  try {
    const { Policy: policy } = await client.send(
      new CreatePolicyCommand({
        PolicyName: `${POLICY_NAME_PREFIX}${randomUUID()}`,
        Path: SERVICE_ROLE_PATH,
        PolicyDocument: basicExecutionPolicy(region, accountIdFromArn(roleArn), functionName),
      }),
    );
    policyArn = policy?.Arn ?? '';
    await client.send(new AttachRolePolicyCommand({ RoleName: roleName, PolicyArn: policyArn }));
    return { roleName, roleArn, policyArn };
  } catch (error) {
    // Best effort: the original error matters more than a failed clean-up
    if (policyArn) {
      await client.send(new DeletePolicyCommand({ PolicyArn: policyArn })).catch(() => undefined);
    }
    await client.send(new DeleteRoleCommand({ RoleName: roleName })).catch(() => undefined);
    throw error;
  }
}

/** Undoes createBasicExecutionRole when the function itself could not be created. */
export async function deleteBasicExecutionRole(
  client: IAMClient,
  role: CreatedExecutionRole,
): Promise<void> {
  await client.send(
    new DetachRolePolicyCommand({ RoleName: role.roleName, PolicyArn: role.policyArn }),
  );
  await client.send(new DeletePolicyCommand({ PolicyArn: role.policyArn }));
  const { PolicyNames: inlinePolicies = [] } = await client.send(
    new ListRolePoliciesCommand({ RoleName: role.roleName }),
  );
  for (const policyName of inlinePolicies) {
    await client.send(
      new DeleteRolePolicyCommand({ RoleName: role.roleName, PolicyName: policyName }),
    );
  }
  await client.send(new DeleteRoleCommand({ RoleName: role.roleName }));
}
