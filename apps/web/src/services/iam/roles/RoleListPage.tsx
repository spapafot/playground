import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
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
import { formatTimeAgo } from '../iam-format';
import { iamPaths } from '../iam-paths';
import { useRoles } from '../iam-queries';
import type { RoleSummary } from '../iam-types';
import { PROTECTED_REASONS } from '../protected-entities/protected-entities';
import { DeleteRolesModal } from './DeleteRolesModal';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'roles';
const ROLES_DESCRIPTION =
  'An IAM role is an identity you can create that has specific permissions with credentials ' +
  'that are valid for short durations. Roles can be assumed by entities that you trust.';

function TrustedEntities({ role }: { role: RoleSummary }) {
  if (role.trustedEntities.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <>
      {role.trustedEntities.map((entity) => (
        <Box key={entity}>{entity}</Box>
      ))}
    </>
  );
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<RoleSummary>[] = [
  {
    id: 'roleName',
    header: 'Role name',
    cell: (role) => <RouterLink href={iamPaths.role(role.roleName)}>{role.roleName}</RouterLink>,
    sortingField: 'roleName',
    isRowHeader: true,
  },
  {
    id: 'trustedEntities',
    header: 'Trusted entities',
    cell: (role) => <TrustedEntities role={role} />,
  },
  {
    id: 'lastActivity',
    header: 'Last activity',
    cell: (role) => formatTimeAgo(role.lastUsedDate),
    sortingField: 'lastUsedDate',
  },
];

function matchesRole(role: RoleSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [role.roleName, role.arn, ...role.trustedEntities].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

function formatCounter(totalCount: number, selectedCount: number): string {
  return selectedCount > 0 ? `(${selectedCount}/${totalCount})` : `(${totalCount})`;
}

export function RoleListPage() {
  const { data: roles, error, isPending, isFetching, refetch } = useRoles();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list drops before the dialog reports success
  const [deletingRoles, setDeletingRoles] = useState<readonly RoleSummary[]>([]);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(roles ?? [], {
      filtering: {
        filteringFunction: matchesRole,
        empty: (
          <EmptyState
            title="No roles to display"
            description="To get started, create a role."
            action={<Button onClick={() => navigate(iamPaths.createRole)}>Create role</Button>}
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
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'roleName' } } },
      selection: { trackBy: 'roleName' },
    });

  const selectedRoles = collectionProps.selectedItems ?? [];
  const deleteLockedReason = selectedRoles.some((role) => role.isServiceLinked)
    ? PROTECTED_REASONS.serviceLinkedRole
    : undefined;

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
        selectionType="multi"
        trackBy="roleName"
        loading={isPending}
        loadingText="Loading roles"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Role selection',
          allItemsSelectionLabel: () => 'Select all roles',
          itemSelectionLabel: (_selection, role) => `Select ${role.roleName}`,
          tableLabel: 'Roles',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={formatCounter(roles?.length ?? 0, selectedRoles.length)}
            info={<InfoLink topic="Roles" />}
            description={ROLES_DESCRIPTION}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh roles"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={selectedRoles.length === 0 || deleteLockedReason !== undefined}
                  disabledReason={deleteLockedReason}
                  onClick={() => setDeletingRoles(selectedRoles)}
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(iamPaths.createRole)}>
                  Create role
                </Button>
              </SpaceBetween>
            }
          >
            Roles
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Search"
            filteringAriaLabel="Search roles"
            countText={matchCountText(filteredItemsCount)}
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
      {deletingRoles.length > 0 && (
        <DeleteRolesModal
          roles={[...deletingRoles]}
          onDismiss={() => setDeletingRoles([])}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
