import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  type IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { AUTHENTICATED_ROLE, UNAUTHENTICATED_ROLE } from './identity-pool-model.js';

const POLICY_VERSION = '2012-10-17';
const IDENTITY_POOL_ROLE_PATH = '/service-role/';
/** The inline policy's name; a role cannot be deleted before it is removed. */
const IDENTITY_POOL_ROLE_POLICY_NAME = 'CognitoIdentityPoolPermissions';

export type IdentityType = typeof AUTHENTICATED_ROLE | typeof UNAUTHENTICATED_ROLE;

/** A role that exists, or the name of the default role to create. */
export type RoleChoice = { mode: 'existing'; roleArn: string } | { mode: 'new'; roleName: string };

/** The policy that the console shows for its default roles. */
export const DEFAULT_ROLE_POLICY = {
  Version: POLICY_VERSION,
  Statement: [
    { Effect: 'Allow', Action: ['cognito-identity:GetCredentialsForIdentity'], Resource: ['*'] },
  ],
};

/**
 * Cognito passes the attributes for access control as session tags. Without the second action the
 * users of a provider with a claim mapping get no credentials. Guests have no claims.
 */
const TRUSTED_ACTIONS: Record<IdentityType, string[]> = {
  [AUTHENTICATED_ROLE]: ['sts:AssumeRoleWithWebIdentity', 'sts:TagSession'],
  [UNAUTHENTICATED_ROLE]: ['sts:AssumeRoleWithWebIdentity'],
};

/** Lets only the identities of one pool take the role, and only guests or only signed-in users. */
export function toTrustPolicy(identityPoolId: string, identityType: IdentityType): object {
  return {
    Version: POLICY_VERSION,
    Statement: [
      {
        Effect: 'Allow',
        Principal: { Federated: 'cognito-identity.amazonaws.com' },
        Action: TRUSTED_ACTIONS[identityType],
        Condition: {
          StringEquals: { 'cognito-identity.amazonaws.com:aud': identityPoolId },
          'ForAnyValue:StringLike': { 'cognito-identity.amazonaws.com:amr': identityType },
        },
      },
    ],
  };
}

export async function deleteDefaultRole(iam: IAMClient, roleName: string): Promise<void> {
  await iam.send(
    new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: IDENTITY_POOL_ROLE_POLICY_NAME }),
  );
  await iam.send(new DeleteRoleCommand({ RoleName: roleName }));
}

/** The console's "Create default role". Answers the ARN; a failure leaves no role behind. */
export async function createDefaultRole(
  iam: IAMClient,
  roleName: string,
  identityPoolId: string,
  identityType: IdentityType,
): Promise<string> {
  return withReportedRollback(`The IAM role ${roleName} still exists.`, async (onFailure) => {
    const { Role } = await iam.send(
      new CreateRoleCommand({
        RoleName: roleName,
        Path: IDENTITY_POOL_ROLE_PATH,
        AssumeRolePolicyDocument: JSON.stringify(toTrustPolicy(identityPoolId, identityType)),
      }),
    );
    onFailure(() => iam.send(new DeleteRoleCommand({ RoleName: roleName })));
    if (!Role?.Arn) throw new Error(`CreateRole returned no role for ${roleName}.`);
    await iam.send(
      new PutRolePolicyCommand({
        RoleName: roleName,
        PolicyName: IDENTITY_POOL_ROLE_POLICY_NAME,
        PolicyDocument: JSON.stringify(DEFAULT_ROLE_POLICY),
      }),
    );
    return Role.Arn;
  });
}
