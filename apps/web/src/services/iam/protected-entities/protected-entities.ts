import { useQuery } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import type { PrincipalKind } from '../iam-types';

/** Mirrors ProtectedEntities in apps/api/src/services/iam/protected-entities. */
export interface ProtectedEntities {
  userName: string | null;
  groupNames: string[];
  policyArns: string[];
}

/** The API refuses these changes with the same words; the pages say why before anyone tries. */
export const PROTECTED_REASONS = {
  user: "Playground signs its requests as this user, so it can't change its permissions.",
  group:
    "Playground signs its requests as a member of this user group, so it can't change the group's permissions.",
  policy:
    "Playground signs its requests as a user this policy applies to, so it can't change the policy.",
  serviceLinkedRole: 'This service-linked role is only modifiable by AWS.',
} as const;

/** Under ['iam', ...] so every IAM mutation refreshes it: a new group or policy can change it. */
const PROTECTED_ENTITIES_KEY = ['iam', 'protected-entities'] as const;

export function useProtectedEntities() {
  return useQuery<ProtectedEntities, ApiError>({
    queryKey: PROTECTED_ENTITIES_KEY,
    queryFn: async () =>
      (await request<{ protectedEntities: ProtectedEntities }>('/iam/protected-entities'))
        .protectedEntities,
  });
}

export interface ProtectedReasons {
  user: (userName: string) => string | undefined;
  /** The first protected user among several, for actions on a selection. */
  users: (userNames: readonly string[]) => string | undefined;
  group: (groupName: string) => string | undefined;
  groups: (groupNames: readonly string[]) => string | undefined;
  policy: (policyArn: string) => string | undefined;
  role: (role: { isServiceLinked: boolean }) => string | undefined;
  principal: (kind: PrincipalKind, name: string, isServiceLinked?: boolean) => string | undefined;
}

/**
 * Why a user, group, policy or role can't be changed from Playground, or undefined when it can.
 * Until the list loads, or when it fails, nothing is disabled: the API still refuses.
 */
export function useProtectedReasons(): ProtectedReasons {
  const { data } = useProtectedEntities();
  const user = (userName: string) =>
    data?.userName === userName ? PROTECTED_REASONS.user : undefined;
  const group = (groupName: string) =>
    data?.groupNames.includes(groupName) ? PROTECTED_REASONS.group : undefined;
  const role = ({ isServiceLinked }: { isServiceLinked: boolean }) =>
    isServiceLinked ? PROTECTED_REASONS.serviceLinkedRole : undefined;
  return {
    user,
    users: (userNames) => userNames.map(user).find((reason) => reason !== undefined),
    group,
    groups: (groupNames) => groupNames.map(group).find((reason) => reason !== undefined),
    policy: (policyArn) =>
      data?.policyArns.includes(policyArn) ? PROTECTED_REASONS.policy : undefined,
    role,
    principal: (kind, name, isServiceLinked = false) => {
      if (kind === 'user') return user(name);
      if (kind === 'group') return group(name);
      return role({ isServiceLinked });
    },
  };
}
