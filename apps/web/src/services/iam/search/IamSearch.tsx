import Autosuggest, { type AutosuggestProps } from '@cloudscape-design/components/autosuggest';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { iamApi } from '../iam-api';
import { iamQueryKeys } from '../iam-queries';
import { identityProvidersApi } from '../identity-providers/identity-providers-api';
import { identityProviderQueryKeys } from '../identity-providers/identity-providers-queries';
import { MAX_RESULTS_PER_GROUP, searchIamResources, type IamSearchGroup } from './iam-search-model';

function groupLabel(group: IamSearchGroup): string {
  if (group.total <= MAX_RESULTS_PER_GROUP) {
    return `${group.label} (${group.total})`;
  }
  return `${group.label} (first ${MAX_RESULTS_PER_GROUP} of ${group.total})`;
}

const NO_MATCH_TEXT = 'No matching IAM resources';

function toOptions(groups: readonly IamSearchGroup[]): AutosuggestProps.Options {
  return groups.map((group) => ({
    label: groupLabel(group),
    options: group.results.map((result) => ({ value: result.href, label: result.name })),
  }));
}

/**
 * The "Search IAM" box at the top of the side navigation. It loads the resource lists only once
 * something is typed, and shares their queries with the list pages.
 */
export function IamSearch() {
  const [searchText, setSearchText] = useState('');
  const navigate = useNavigate();
  const enabled = searchText.trim().length > 0;
  const queries = [
    useQuery({ queryKey: iamQueryKeys.roles, queryFn: iamApi.listRoles, enabled }),
    useQuery({ queryKey: iamQueryKeys.policies, queryFn: iamApi.listPolicies, enabled }),
    useQuery({ queryKey: iamQueryKeys.users, queryFn: iamApi.listUsers, enabled }),
    useQuery({ queryKey: iamQueryKeys.groups, queryFn: iamApi.listGroups, enabled }),
    useQuery({
      queryKey: identityProviderQueryKeys.all,
      queryFn: identityProvidersApi.list,
      enabled,
    }),
  ] as const;
  const [roles, policies, users, groups, identityProviders] = queries;
  const statusType = queries.some((query) => query.isPending)
    ? 'loading'
    : queries.some((query) => query.isError)
      ? 'error'
      : 'finished';

  const options = toOptions(
    searchIamResources(searchText, {
      roles: roles.data ?? [],
      policies: policies.data ?? [],
      users: users.data ?? [],
      groups: groups.data ?? [],
      identityProviders: identityProviders.data ?? [],
    }),
  );

  function openResource(href: string): void {
    setSearchText('');
    navigate(href);
  }

  return (
    <Autosuggest
      value={searchText}
      options={options}
      filteringType="manual"
      hideEnteredTextOption
      statusType={enabled ? statusType : 'finished'}
      loadingText="Loading IAM resources"
      errorText="IAM resources couldn't be loaded"
      // Autosuggest shows "empty" only before anything is typed; a search with no result needs
      // the filtering text, which it shows once the lists have loaded
      filteringResultsText={(matchesCount) => (matchesCount === 0 ? NO_MATCH_TEXT : '')}
      placeholder="Search IAM"
      ariaLabel="Search IAM"
      onChange={({ detail }) => setSearchText(detail.value)}
      onSelect={({ detail }) => openResource(detail.value)}
    />
  );
}
