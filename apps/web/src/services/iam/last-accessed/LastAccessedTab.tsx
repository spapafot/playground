import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { TableFilterRow } from '../components/TableFilterRow';
import { formatTimeAgo } from '../iam-format';
import { iamPaths } from '../iam-paths';
import type { GrantingPolicy, ServiceAccess } from './last-accessed-api';
import { useLastAccessed } from './last-accessed-queries';

export const NOT_ACCESSED_TEXT = 'Not accessed in the tracking period';
const ALL_SERVICES = 'all';
const ACCESSED = 'accessed';
const NOT_ACCESSED = 'not-accessed';
const ACCESS_FILTER_OPTIONS: SelectProps.Option[] = [
  { value: ALL_SERVICES, label: 'All services' },
  { value: ACCESSED, label: 'Accessed in the tracking period' },
  { value: NOT_ACCESSED, label: NOT_ACCESSED_TEXT },
];

/** The noun in the description: "this role", "this user group", "this policy". */
export type LastAccessedEntity = 'role' | 'user' | 'user group' | 'policy';

function GrantingPoliciesCell({ policies }: { policies: GrantingPolicy[] }) {
  if (policies.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <SpaceBetween size="xxxs">
      {policies.map((policy) =>
        policy.arn ? (
          <RouterLink key={policy.arn} href={iamPaths.policy(policy.arn)}>
            {policy.name}
          </RouterLink>
        ) : (
          <span key={`inline:${policy.name}`}>{policy.name}</span>
        ),
      )}
    </SpaceBetween>
  );
}

function columnDefinitions(showsPolicies: boolean): TableProps.ColumnDefinition<ServiceAccess>[] {
  const columns: TableProps.ColumnDefinition<ServiceAccess>[] = [
    {
      id: 'service',
      header: 'Service',
      cell: (service) => service.serviceName,
      sortingField: 'serviceName',
    },
  ];
  if (showsPolicies) {
    columns.push({
      id: 'policies',
      header: 'Policies granting permissions',
      cell: (service) => <GrantingPoliciesCell policies={service.grantingPolicies} />,
    });
  }
  columns.push({
    id: 'lastAccessed',
    header: 'Last accessed',
    cell: (service) =>
      service.lastAuthenticated ? formatTimeAgo(service.lastAuthenticated) : NOT_ACCESSED_TEXT,
    sortingField: 'lastAuthenticated',
  });
  return columns;
}

function matchesAccess(service: ServiceAccess, accessFilter: string): boolean {
  if (accessFilter === ACCESSED) return service.lastAuthenticated !== null;
  if (accessFilter === NOT_ACCESSED) return service.lastAuthenticated === null;
  return true;
}

interface LastAccessedTabProps {
  /** The ARN of the role, user, user group or policy. */
  arn: string;
  entity: LastAccessedEntity;
}

/** The "Last Accessed" tab (role, user, policy) and "Access Advisor" tab (user group). */
export function LastAccessedTab({ arn, entity }: LastAccessedTabProps) {
  const { data, error, isPending, isFetching, refetch } = useLastAccessed(arn);
  const [accessFilter, setAccessFilter] = useState(ALL_SERVICES);
  const services = (data?.services ?? []).filter((service) => matchesAccess(service, accessFilter));
  const { items, actions, collectionProps, filterProps, filteredItemsCount } = useCollection(
    services,
    {
      filtering: {
        filteringFunction: (service, filteringText) =>
          service.serviceName.toLowerCase().includes(filteringText.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No services"
            description={`No policy of this ${entity} allows access to a service.`}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="We can't find a match."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: { defaultState: { sortingColumn: { sortingField: 'serviceName' } } },
    },
  );
  const selectedAccessOption =
    ACCESS_FILTER_OPTIONS.find((option) => option.value === accessFilter) ?? null;
  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="last accessed information"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions(entity !== 'policy')}
        trackBy="namespace"
        variant="container"
        resizableColumns
        loading={isPending}
        loadingText="Loading last accessed information"
        header={
          <Header
            variant="h2"
            counter={data ? `(${data.services.length})` : undefined}
            info={<InfoLink topic="Last accessed information" />}
            description={`Last accessed information shows the services that this ${entity} can access and when those services were last accessed. Review this data to remove unused permissions.`}
            actions={
              <Button
                iconName="refresh"
                ariaLabel="Refresh last accessed information"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            }
          >
            Allowed services
          </Header>
        }
        filter={
          <TableFilterRow
            search={
              <TextFilter
                {...filterProps}
                filteringPlaceholder="Find services"
                filteringAriaLabel="Find services"
                countText={matchCountText(filteredItemsCount)}
              />
            }
            select={
              <FormField label="Filter by last accessed">
                <Select
                  selectedOption={selectedAccessOption}
                  options={ACCESS_FILTER_OPTIONS}
                  ariaLabel="Filter by last accessed"
                  onChange={({ detail }) =>
                    setAccessFilter(detail.selectedOption.value ?? ALL_SERVICES)
                  }
                />
              </FormField>
            }
          />
        }
      />
    </SpaceBetween>
  );
}
