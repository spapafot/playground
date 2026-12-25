import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { formatSelectionCounter } from '../../../utils/table-text';
import { PolicyTypeSelect } from '../components/PolicyTypeSelect';
import { TableFilterRow } from '../components/TableFilterRow';
import { ALL_TYPES_OPTION, formatUsedAs, matchesTypeFilter } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { usePolicies } from '../iam-queries';
import type { PolicySummary } from '../iam-types';
import { useProtectedReasons } from '../protected-entities/protected-entities';
import { DeletePolicyModal } from './DeletePolicyModal';
import {
  AttachEntitiesModal,
  DetachEntitiesPickerModal,
  SetBoundaryEntitiesModal,
} from './PolicyEntityModals';

const RESOURCE_LABEL = 'policies';
/** Wide enough for long AWS managed policy names, as in the console. */
const POLICY_NAME_COLUMN_WIDTH = 360;

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<PolicySummary>[] = [
  {
    id: 'policyName',
    width: POLICY_NAME_COLUMN_WIDTH,
    header: 'Policy name',
    cell: (policy) => (
      <RouterLink href={iamPaths.policy(policy.arn)}>{policy.policyName}</RouterLink>
    ),
    sortingField: 'policyName',
    isRowHeader: true,
  },
  { id: 'type', header: 'Type', cell: (policy) => policy.type, sortingField: 'type' },
  { id: 'usedAs', header: 'Used as', cell: formatUsedAs },
  {
    id: 'description',
    header: 'Description',
    cell: (policy) => policy.description ?? EMPTY_VALUE,
  },
];

function matchesPolicy(policy: PolicySummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [policy.policyName, policy.description ?? '', policy.arn].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

type PolicyActionKind = 'attach' | 'detach' | 'boundary';

/** Held by policy, so a dialog stays open while the list refreshes underneath it. */
type OpenModal = {
  kind: PolicyActionKind | 'delete';
  policy: Pick<PolicySummary, 'policyName' | 'arn'>;
} | null;

export function PolicyListPage() {
  const { data: policies, error, isPending, isFetching, refetch } = usePolicies();
  const navigate = useNavigate();
  const protectedReasons = useProtectedReasons();
  const [typeFilter, setTypeFilter] = useState<string>(ALL_TYPES_OPTION.value);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const typedPolicies = (policies ?? []).filter((policy) =>
    matchesTypeFilter(policy.type, typeFilter),
  );

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(typedPolicies, {
      filtering: {
        filteringFunction: matchesPolicy,
        empty: (
          <EmptyState
            title="No resources"
            description="No policies to display."
            action={<Button onClick={() => navigate(iamPaths.createPolicy)}>Create policy</Button>}
          />
        ),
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
      selection: { trackBy: 'arn' },
    });

  // The selection keeps the row as it was, so the policy is looked up in the current list
  const selectedArn = collectionProps.selectedItems?.[0]?.arn;
  const selectedPolicy = policies?.find(({ arn }) => arn === selectedArn);
  // AWS managed policies cannot be deleted
  const canDelete = selectedPolicy?.type === 'Customer managed';
  const deleteLockedReason = selectedPolicy && protectedReasons.policy(selectedPolicy.arn);

  return (
    <SpaceBetween size="m">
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
        columnDefinitions={COLUMN_DEFINITIONS}
        variant="full-page"
        stickyHeader
        resizableColumns
        selectionType="single"
        trackBy="arn"
        loading={isPending}
        loadingText="Loading policies"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Policy selection',
          itemSelectionLabel: (_selection, policy) => `Select ${policy.policyName}`,
          tableLabel: 'Policies',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={formatSelectionCounter(policies?.length ?? 0, selectedPolicy !== undefined)}
            info={<InfoLink topic="Policies" />}
            description="A policy is an object in AWS that defines permissions."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh policies"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <ButtonDropdown
                  disabled={!selectedPolicy}
                  items={[
                    { id: 'attach', text: 'Attach' },
                    { id: 'detach', text: 'Detach' },
                    { id: 'boundary', text: 'Set as permissions boundary' },
                  ]}
                  onItemClick={({ detail }) =>
                    selectedPolicy &&
                    setOpenModal({
                      kind: detail.id as PolicyActionKind,
                      policy: { policyName: selectedPolicy.policyName, arn: selectedPolicy.arn },
                    })
                  }
                >
                  Actions
                </ButtonDropdown>
                <Button
                  disabled={!canDelete || deleteLockedReason !== undefined}
                  disabledReason={deleteLockedReason}
                  onClick={() =>
                    selectedPolicy &&
                    setOpenModal({
                      kind: 'delete',
                      policy: { policyName: selectedPolicy.policyName, arn: selectedPolicy.arn },
                    })
                  }
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(iamPaths.createPolicy)}>
                  Create policy
                </Button>
              </SpaceBetween>
            }
          >
            Policies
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
      {openModal?.kind === 'delete' && (
        <DeletePolicyModal
          policy={openModal.policy}
          onDismiss={() => setOpenModal(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
      {openModal?.kind === 'attach' && (
        <AttachEntitiesModal policy={openModal.policy} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'detach' && (
        <DetachEntitiesPickerModal policy={openModal.policy} onDismiss={() => setOpenModal(null)} />
      )}
      {openModal?.kind === 'boundary' && (
        <SetBoundaryEntitiesModal policy={openModal.policy} onDismiss={() => setOpenModal(null)} />
      )}
    </SpaceBetween>
  );
}
