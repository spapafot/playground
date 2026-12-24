import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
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
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ALL_TYPES_OPTION, matchesTypeFilter } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { usePrincipalPolicies, useRemovePrincipalPolicies } from '../iam-queries';
import type { AttachedPolicy, PrincipalKind } from '../iam-types';
import { PolicyTypeSelect } from './PolicyTypeSelect';
import { TableFilterRow } from './TableFilterRow';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'policies';
const ATTACH_POLICIES_ITEM_ID = 'attach-policies';
const CREATE_INLINE_POLICY_ITEM_ID = 'create-inline-policy';

/** The third column: "Attached entities" on roles and groups, "Attached via" on users. */
export type PermissionsThirdColumn = 'attachedEntities' | 'attachedVia';

interface PermissionsPoliciesTableProps {
  kind: PrincipalKind;
  name: string;
  /** The identity's ARN, which "Simulate" hands to the Policy simulator. */
  arn: string;
  /** For example "You can attach up to 20 managed policies." */
  description: string;
  thirdColumn: PermissionsThirdColumn;
  /** Why the identity's policies can't be changed (protected-entities.ts), if they can't. */
  lockedReason?: string;
}

/** Identifies a row: inline policies have no ARN, and users list group policies too. */
function rowKey(policy: AttachedPolicy): string {
  return [policy.viaGroupName ?? '', policy.policyArn ?? `inline:${policy.policyName}`].join('|');
}

function PolicyNameCell({ policy }: { policy: AttachedPolicy }) {
  if (policy.policyArn === null) return <>{policy.policyName}</>;
  return <RouterLink href={iamPaths.policy(policy.policyArn)}>{policy.policyName}</RouterLink>;
}

function AttachedViaCell({ policy }: { policy: AttachedPolicy }) {
  if (policy.viaGroupName === null) return <>Directly</>;
  return (
    <>
      Group{' '}
      <RouterLink href={iamPaths.group(policy.viaGroupName)}>{policy.viaGroupName}</RouterLink>
    </>
  );
}

function buildColumns(thirdColumn: PermissionsThirdColumn) {
  const columns: TableProps.ColumnDefinition<AttachedPolicy>[] = [
    {
      id: 'policyName',
      header: 'Policy name',
      cell: (policy) => <PolicyNameCell policy={policy} />,
      sortingField: 'policyName',
      isRowHeader: true,
    },
    { id: 'type', header: 'Type', cell: (policy) => policy.type, sortingField: 'type' },
  ];
  if (thirdColumn === 'attachedEntities') {
    columns.push({
      id: 'attachedEntities',
      header: 'Attached entities',
      cell: (policy) => policy.attachmentCount ?? EMPTY_VALUE,
    });
  } else {
    columns.push({
      id: 'attachedVia',
      header: 'Attached via',
      cell: (policy) => <AttachedViaCell policy={policy} />,
    });
  }
  return columns;
}

function matchesSearch(policy: AttachedPolicy, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [policy.policyName, policy.viaGroupName ?? ''].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

interface RemovePoliciesModalProps {
  kind: PrincipalKind;
  name: string;
  policies: AttachedPolicy[];
  onDismiss: () => void;
  onRemoved: () => void;
}

/** Built without a capture: confirms "Remove" before detaching or deleting the policies. */
function RemovePoliciesModal({
  kind,
  name,
  policies,
  onDismiss,
  onRemoved,
}: RemovePoliciesModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const removePolicies = useRemovePrincipalPolicies(kind, name);
  const isSingle = policies.length === 1;

  function remove(): void {
    removePolicies.mutate(policies, {
      onSuccess: ({ succeeded, failures }) => {
        if (succeeded.length > 0) {
          const names = succeeded.map((policy) => policy.policyName).join(', ');
          notify({ type: 'success', content: `Removed ${names} from ${name}.` });
        }
        for (const { item, error } of failures) {
          reportError(error, `Failed to remove ${item.policyName}`);
        }
        onRemoved();
      },
      onError: (error) => reportError(error, 'Failed to remove policies'),
      onSettled: onDismiss,
    });
  }

  return (
    <Modal
      visible
      header={isSingle ? `Remove ${policies[0]?.policyName ?? ''}?` : 'Remove policies?'}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={removePolicies.isPending} onClick={remove}>
              Remove
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {isSingle ? 'Remove this policy' : `Remove these ${policies.length} policies`} from{' '}
      <b>{name}</b>? Inline policies are deleted.
    </Modal>
  );
}

/**
 * The "Permissions policies" table of the role, user and group Permissions tabs: managed and
 * inline policies, "Remove", and "Add permissions" > "Attach policies" or "Create inline policy".
 */
export function PermissionsPoliciesTable({
  kind,
  name,
  arn,
  description,
  thirdColumn,
  lockedReason,
}: PermissionsPoliciesTableProps) {
  const navigate = useNavigate();
  const {
    data: policies,
    error,
    isPending,
    isFetching,
    refetch,
  } = usePrincipalPolicies(kind, name);
  const [typeFilter, setTypeFilter] = useState<string>(ALL_TYPES_OPTION.value);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false);
  const attachPoliciesPath = iamPaths.attachPolicies(kind, name);

  const typedPolicies = (policies ?? []).filter((policy) =>
    matchesTypeFilter(policy.type, typeFilter),
  );
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(typedPolicies, {
      filtering: {
        filteringFunction: matchesSearch,
        empty: (
          <EmptyState
            title="No resources"
            description="No permissions policies attached."
            action={
              <Button
                disabled={lockedReason !== undefined}
                disabledReason={lockedReason}
                onClick={() => navigate(attachPoliciesPath)}
              >
                Add permissions
              </Button>
            }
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
      selection: { trackBy: rowKey },
    });

  const selectedPolicies = collectionProps.selectedItems ?? [];
  // A user's group policies are removed on the group, not on the user
  const canRemove =
    selectedPolicies.length > 0 && selectedPolicies.every((policy) => policy.viaGroupName === null);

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
        columnDefinitions={buildColumns(thirdColumn)}
        selectionType="multi"
        trackBy={rowKey}
        variant="container"
        resizableColumns
        loading={isPending}
        loadingText="Loading policies"
        ariaLabels={{
          selectionGroupLabel: 'Policy selection',
          allItemsSelectionLabel: () => 'Select all policies',
          itemSelectionLabel: (_selection, policy) => `Select ${policy.policyName}`,
          tableLabel: 'Permissions policies',
        }}
        header={
          <Header
            counter={`(${policies?.length ?? 0})`}
            info={<InfoLink topic="Permissions policies" />}
            description={description}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh policies"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button onClick={() => navigate(iamPaths.simulateIdentity(arn))}>Simulate</Button>
                <Button
                  disabled={!canRemove || lockedReason !== undefined}
                  disabledReason={lockedReason}
                  onClick={() => setIsRemoveModalOpen(true)}
                >
                  Remove
                </Button>
                <ButtonDropdown
                  disabled={lockedReason !== undefined}
                  disabledReason={lockedReason}
                  items={[
                    { id: ATTACH_POLICIES_ITEM_ID, text: 'Attach policies' },
                    { id: CREATE_INLINE_POLICY_ITEM_ID, text: 'Create inline policy' },
                  ]}
                  onItemClick={({ detail }) => {
                    if (detail.id === ATTACH_POLICIES_ITEM_ID) navigate(attachPoliciesPath);
                    if (detail.id === CREATE_INLINE_POLICY_ITEM_ID) {
                      navigate(iamPaths.createInlinePolicy(kind, name));
                    }
                  }}
                >
                  Add permissions
                </ButtonDropdown>
              </SpaceBetween>
            }
          >
            Permissions policies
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
            select={<PolicyTypeSelect value={typeFilter} onChange={setTypeFilter} includesInline />}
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
      {isRemoveModalOpen && (
        <RemovePoliciesModal
          kind={kind}
          name={name}
          policies={[...selectedPolicies]}
          onDismiss={() => setIsRemoveModalOpen(false)}
          onRemoved={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
