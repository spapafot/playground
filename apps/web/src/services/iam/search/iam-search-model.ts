import type { IdentityProviderSummary } from '../identity-providers/identity-providers-api';
import { iamPaths } from '../iam-paths';
import type { GroupSummary, PolicySummary, RoleSummary, UserSummary } from '../iam-types';

/** Each group shows this many matches; a longer list asks for a more exact search. */
export const MAX_RESULTS_PER_GROUP = 5;

export interface IamSearchLists {
  roles: readonly RoleSummary[];
  policies: readonly PolicySummary[];
  users: readonly UserSummary[];
  groups: readonly GroupSummary[];
  identityProviders: readonly IdentityProviderSummary[];
}

export interface IamSearchResult {
  name: string;
  href: string;
}

export interface IamSearchGroup {
  label: string;
  /** Every match, of which results holds the first MAX_RESULTS_PER_GROUP. */
  total: number;
  results: IamSearchResult[];
}

function matchesFirst(searchText: string) {
  return (left: IamSearchResult, right: IamSearchResult): number => {
    const leftStarts = left.name.toLowerCase().startsWith(searchText);
    const rightStarts = right.name.toLowerCase().startsWith(searchText);
    if (leftStarts !== rightStarts) {
      return leftStarts ? -1 : 1;
    }
    return left.name.localeCompare(right.name);
  };
}

function searchGroup(
  label: string,
  candidates: readonly IamSearchResult[],
  searchText: string,
): IamSearchGroup {
  const matches = candidates
    .filter((candidate) => candidate.name.toLowerCase().includes(searchText))
    .sort(matchesFirst(searchText));
  return { label, total: matches.length, results: matches.slice(0, MAX_RESULTS_PER_GROUP) };
}

/**
 * The roles, policies, users, user groups and identity providers whose names contain the text,
 * case ignored. Names that start with it come first. Groups without a match are left out.
 */
export function searchIamResources(text: string, lists: IamSearchLists): IamSearchGroup[] {
  const searchText = text.trim().toLowerCase();
  if (!searchText) {
    return [];
  }
  const groups = [
    searchGroup(
      'Roles',
      lists.roles.map((role) => ({ name: role.roleName, href: iamPaths.role(role.roleName) })),
      searchText,
    ),
    searchGroup(
      'Policies',
      lists.policies.map((policy) => ({
        name: policy.policyName,
        href: iamPaths.policy(policy.arn),
      })),
      searchText,
    ),
    searchGroup(
      'Users',
      lists.users.map((user) => ({ name: user.userName, href: iamPaths.user(user.userName) })),
      searchText,
    ),
    searchGroup(
      'User groups',
      lists.groups.map((group) => ({
        name: group.groupName,
        href: iamPaths.group(group.groupName),
      })),
      searchText,
    ),
    searchGroup(
      'Identity providers',
      lists.identityProviders.map((provider) => ({
        name: provider.name,
        href: iamPaths.identityProvider(provider.arn),
      })),
      searchText,
    ),
  ];
  return groups.filter((group) => group.total > 0);
}
