import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useMemo, useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import {
  ALL_TYPES_OPTION,
  formatUsedAs,
  isAttachablePolicy,
  matchesTypeFilter,
} from '../iam-format';
import { iamPaths } from '../iam-paths';
import { usePolicies } from '../iam-queries';
import type { PolicySummary } from '../iam-types';
import { PolicyTypeSelect } from './PolicyTypeSelect';
import { TableFilterRow } from './TableFilterRow';
import { matchCountText } from '../../../utils/match-count';

export type PolicyPickerColumn = 'type' | 'usedAs' | 'attachedEntities' | 'description';

const RESOURCE_LABEL = 'policies';
/** Wide enough for long AWS managed policy names, as in the console. */
const POLICY_NAME_COLUMN_WIDTH = 360;

const COLUMN_DEFINITIONS: Record<PolicyPickerColumn, TableProps.ColumnDefinition<PolicySummary>> = {
  type: { id: 'type', header: 'Type', cell: (policy) => policy.type, sortingField: 'type' },
  usedAs: { id: 'usedAs', header: 'Used as', cell: formatUsedAs },
  attachedEntities: {
    id: 'attachedEntities',
    header: 'Attached entities',
    cell: (policy) => policy.attachmentCount,
    sortingField: 'attachmentCount',
  },
  description: {
    id: 'description',
    header: 'Description',
    cell: (policy) => policy.description ?? EMPTY_VALUE,
  },
};

const NAME_COLUMN: TableProps.ColumnDefinition<PolicySummary> = {
  id: 'policyName',
  width: POLICY_NAME_COLUMN_WIDTH,
  header: 'Policy name',
  cell: (policy) => <RouterLink href={iamPaths.policy(policy.arn)}>{policy.policyName}</RouterLink>,
  sortingField: 'policyName',
  isRowHeader: true,
};

interface PolicyPickerTableProps {
  selectedArns: readonly string[];
  onSelectionChange: (policyArns: string[]) => void;
  /** Table heading, for example "Permissions policies". */
  title: string;
  description?: string;
  /** Columns after "Policy name", in order. */
  columns: PolicyPickerColumn[];
  /** Policies already attached, which the table leaves out. */
  excludedArns?: readonly string[];
  /** "single" for choosing one policy, such as a permissions boundary. */
  selectionType?: 'single' | 'multi';
}

function matchesSearch(policy: PolicySummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [policy.policyName, policy.description ?? '', policy.arn].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

/**
 * Multi-select table of managed policies with "Filter by Type", as on the console's "Add
 * permissions" steps. Service-linked role policies are never offered.
 */
export function PolicyPickerTable({
  selectedArns,
  onSelectionChange,
  title,
  description,
  columns,
  excludedArns = [],
  selectionType = 'multi',
}: PolicyPickerTableProps) {
  const { data: policies, error, isPending, isFetching, refetch } = usePolicies();
  const [typeFilter, setTypeFilter] = useState<string>(ALL_TYPES_OPTION.value);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const offeredPolicies = useMemo(
    () =>
      (policies ?? []).filter(
        (policy) => isAttachablePolicy(policy) && !excludedArns.includes(policy.arn),
      ),
    [policies, excludedArns],
  );
  const typedPolicies = offeredPolicies.filter((policy) =>
    matchesTypeFilter(policy.type, typeFilter),
  );

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(typedPolicies, {
      filtering: {
        filteringFunction: matchesSearch,
        empty: <EmptyState title="No resources" description="No policies to display." />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="We can't find a match."
            action={
              <Button
                onClick={() => {
                  actions.setFiltering('');
                  setTypeFilter(ALL_TYPES_OPTION.value);
                }}
              >
                Clear filters
              </Button>
            }
          />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'policyName' } } },
    });

  const selectedItems = offeredPolicies.filter((policy) => selectedArns.includes(policy.arn));
  const counter =
    selectionType === 'multi' && selectedItems.length > 0
      ? `(${selectedItems.length}/${offeredPolicies.length})`
      : `(${offeredPolicies.length})`;

  return (
    <SpaceBetween size="s">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={[NAME_COLUMN, ...columns.map((column) => COLUMN_DEFINITIONS[column])]}
        selectionType={selectionType}
        selectedItems={selectedItems}
        onSelectionChange={({ detail }) =>
          onSelectionChange(detail.selectedItems.map((policy) => policy.arn))
        }
        trackBy="arn"
        variant="container"
        resizableColumns
        loading={isPending}
        loadingText="Loading policies"
        ariaLabels={{
          selectionGroupLabel: 'Policy selection',
          allItemsSelectionLabel: () => 'Select all policies',
          itemSelectionLabel: (_selection, policy) => `Select ${policy.policyName}`,
          tableLabel: title,
        }}
        header={
          <Header
            counter={counter}
            info={<InfoLink topic={title} />}
            description={description}
            actions={
              <Button
                iconName="refresh"
                ariaLabel="Refresh policies"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            }
          >
            {title}
          </Header>
        }
        filter={
          <TableFilterRow
            search={
              <TextFilter
                {...filterProps}
                filteringPlaceholder="Search"
                filteringAriaLabel="Search policies"
                countText={matchCountText(filteredItemsCount)}
              />
            }
            select={<PolicyTypeSelect value={typeFilter} onChange={setTypeFilter} />}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
    </SpaceBetween>
  );
}
