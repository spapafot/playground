import {
  GetRoleCommand,
  GetUserCommand,
  type IAMClient,
  paginateListAttachedGroupPolicies,
  paginateListAttachedUserPolicies,
  paginateListGroupsForUser,
} from '@aws-sdk/client-iam';
import { GetCallerIdentityCommand, type STSClient } from '@aws-sdk/client-sts';
import { isAwsManagedPolicyArn, type PrincipalKind } from '../iam-mappers.js';
import { collect } from '../principal-policies.js';

/**
 * Playground signs every emulator request as one IAM identity. A boundary, a Deny policy or a
 * detached grant on it would also deny the request that undoes the change, and Playground would
 * stay cut off until the emulator is recreated. So that identity, the groups it belongs to and
 * the customer managed policies that apply to it are read-only here.
 */
export interface ProtectedEntities {
  /** The IAM user Playground signs with, or null when it signs as another kind of identity. */
  userName: string | null;
  groupNames: string[];
  /** Customer managed policies attached to the user or its groups, and its boundary policy. */
  policyArns: string[];
}

export const PROTECTED_REASONS = {
  user: "Playground signs its requests as this user, so it can't change its permissions.",
  group:
    "Playground signs its requests as a member of this user group, so it can't change the group's permissions.",
  policy:
    "Playground signs its requests as a user this policy applies to, so it can't change the policy.",
} as const;

const PROTECTED_IDENTITY_ERROR = 'ProtectedIdentityException';
const UNMODIFIABLE_ENTITY_ERROR = 'UnmodifiableEntityException';
const HTTP_CONFLICT = 409;
/** Service-linked roles live under this path; AWS lets only the service change them. */
export const SERVICE_LINKED_ROLE_PATH = '/aws-service-role/';
const USER_ARN = /^arn:aws[\w-]*:iam::\d{12}:user\/(?:.*\/)?([^/]+)$/;

function conflict(name: string, message: string): Error {
  return Object.assign(new Error(message), {
    name,
    $metadata: { httpStatusCode: HTTP_CONFLICT },
  });
}

/** AWS's own refusal for a service-linked role, raised before any change is attempted. */
export function serviceLinkedRoleError(roleName: string): Error {
  return conflict(
    UNMODIFIABLE_ENTITY_ERROR,
    `Cannot perform the operation on the protected role '${roleName}' - this role is only modifiable by AWS`,
  );
}

export function userNameFromArn(arn: string | undefined): string | null {
  return USER_ARN.exec(arn ?? '')?.[1] ?? null;
}

// Keyed by client: the client factory builds new clients when the emulator session changes,
// so a new session (new credentials) looks the identity up again
const signingUsers = new WeakMap<STSClient, Promise<string | null>>();

/** The IAM user name of the credentials Playground signs with, from GetCallerIdentity. */
export function getSigningUserName(getSts: () => STSClient): Promise<string | null> {
  const sts = getSts();
  const cached = signingUsers.get(sts);
  if (cached) return cached;
  const lookup = sts
    .send(new GetCallerIdentityCommand({}))
    .then((response) => userNameFromArn(response.Arn));
  signingUsers.set(sts, lookup);
  lookup.catch(() => signingUsers.delete(sts));
  return lookup;
}

export interface ProtectedEntitiesClients {
  iam: () => IAMClient;
  sts: () => STSClient;
}

export function createProtectedEntities(clients: ProtectedEntitiesClients) {
  const signingUserName = () => getSigningUserName(clients.sts);

  async function groupsOf(userName: string): Promise<string[]> {
    const groups = await collect(
      paginateListGroupsForUser({ client: clients.iam() }, { UserName: userName }),
      (page) => page.Groups,
    );
    return groups.map((group) => group.GroupName ?? '');
  }

  async function attachedPolicyArns(kind: 'user' | 'group', name: string): Promise<string[]> {
    const policies =
      kind === 'user'
        ? await collect(
            paginateListAttachedUserPolicies({ client: clients.iam() }, { UserName: name }),
            (page) => page.AttachedPolicies,
          )
        : await collect(
            paginateListAttachedGroupPolicies({ client: clients.iam() }, { GroupName: name }),
            (page) => page.AttachedPolicies,
          );
    return policies.map((policy) => policy.PolicyArn ?? '');
  }

  async function getProtectedEntities(): Promise<ProtectedEntities> {
    const userName = await signingUserName();
    if (!userName) return { userName: null, groupNames: [], policyArns: [] };
    const [groupNames, userPolicyArns, user] = await Promise.all([
      groupsOf(userName),
      attachedPolicyArns('user', userName),
      clients.iam().send(new GetUserCommand({ UserName: userName })),
    ]);
    const groupPolicyArns = await Promise.all(
      groupNames.map((groupName) => attachedPolicyArns('group', groupName)),
    );
    const boundaryArn = user?.User?.PermissionsBoundary?.PermissionsBoundaryArn;
    const policyArns = [
      ...new Set([
        ...userPolicyArns,
        ...groupPolicyArns.flat(),
        ...(boundaryArn ? [boundaryArn] : []),
      ]),
    ].filter((arn) => arn && !isAwsManagedPolicyArn(arn));
    return { userName, groupNames, policyArns };
  }

  async function assertUsersChangeable(userNames: readonly string[]): Promise<void> {
    const userName = await signingUserName();
    if (userName && userNames.includes(userName))
      throw conflict(PROTECTED_IDENTITY_ERROR, PROTECTED_REASONS.user);
  }

  async function assertGroupChangeable(groupName: string): Promise<void> {
    const userName = await signingUserName();
    if (userName && (await groupsOf(userName)).includes(groupName)) {
      throw conflict(PROTECTED_IDENTITY_ERROR, PROTECTED_REASONS.group);
    }
  }

  async function assertPolicyChangeable(policyArn: string): Promise<void> {
    if (isAwsManagedPolicyArn(policyArn)) return;
    if ((await getProtectedEntities()).policyArns.includes(policyArn)) {
      throw conflict(PROTECTED_IDENTITY_ERROR, PROTECTED_REASONS.policy);
    }
  }

  async function assertRoleChangeable(roleName: string): Promise<void> {
    const response = await clients.iam().send(new GetRoleCommand({ RoleName: roleName }));
    if (response?.Role?.Path?.startsWith(SERVICE_LINKED_ROLE_PATH)) {
      throw serviceLinkedRoleError(roleName);
    }
  }

  /** Before changing the policies or the boundary of a role, user or group. */
  async function assertPrincipalChangeable(kind: PrincipalKind, name: string): Promise<void> {
    if (kind === 'user') return assertUsersChangeable([name]);
    if (kind === 'group') return assertGroupChangeable(name);
    return assertRoleChangeable(name);
  }

  return {
    getProtectedEntities,
    assertUsersChangeable,
    assertGroupChangeable,
    assertPolicyChangeable,
    assertRoleChangeable,
    assertPrincipalChangeable,
  };
}

export type ProtectedEntitiesGuard = ReturnType<typeof createProtectedEntities>;
