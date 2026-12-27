import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { currentSelection } from '../../components/current-selection';
import { BoldEmptyState } from '../components/BoldEmptyState';
import { DeleteResourceModal } from '../components/DeleteResourceModal';
import { StatusCell } from '../components/StatusCell';
import { matchesAny, PAGINATION_LABELS } from '../components/table-labels';
import { utcOffsetLabel } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useBrowserProfiles, useDeleteBrowserProfile } from '../tools-queries';
import type { BrowserProfile } from '../tools-types';
import { matchCountText } from '../../../../utils/match-count';

function profileColumns(): TableProps.ColumnDefinition<BrowserProfile>[] {
  return [
    {
      id: 'name',
      header: 'Profile name',
      cell: (profile) => (
        <RouterLink href={toolsPaths.profile(profile.id)}>{profile.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (profile) => <StatusCell status={profile.status} />,
      sortingField: 'status',
    },
    {
      id: 'description',
      header: 'Description',
      cell: (profile) => profile.description ?? EMPTY_VALUE,
      sortingField: 'description',
    },
    { id: 'arn', header: 'Profile ARN', cell: (profile) => profile.arn },
    {
      id: 'createdAt',
      header: `Date created (${utcOffsetLabel()})`,
      cell: (profile) => formatDateTime(profile.createdAt),
      sortingField: 'createdAt',
    },
  ];
}

export function ProfilesTable() {
  const { data: profiles, error, isPending, refetch } = useBrowserProfiles();
  const deleteProfile = useDeleteBrowserProfile();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingProfile, setDeletingProfile] = useState<BrowserProfile | null>(null);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(profiles ?? [], {
      filtering: {
        filteringFunction: (profile, text) =>
          matchesAny([profile.name, profile.id, profile.description], text),
        empty: <BoldEmptyState title="No profiles" />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="No profiles match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'createdAt' }, isDescending: true },
      },
      selection: { trackBy: 'id', keepSelection: true },
    });
  const [selected] = currentSelection(profiles, collectionProps.selectedItems, ({ id }) => id);

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="browser profiles"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={profileColumns()}
        variant="container"
        resizableColumns
        selectionType="single"
        trackBy="id"
        loading={isPending}
        loadingText="Loading profiles"
        ariaLabels={{
          selectionGroupLabel: 'Profile selection',
          itemSelectionLabel: (_selection, profile) => `Select ${profile.name}`,
          tableLabel: 'Profiles',
        }}
        header={
          <Header
            counter={`(${profiles?.length ?? 0})`}
            info={<InfoLink topic="Profiles" />}
            description="Reusable profiles save local storage and cookies across browser sessions."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button disabled={!selected} onClick={() => setDeletingProfile(selected ?? null)}>
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(toolsPaths.createProfile)}>
                  Create
                </Button>
              </SpaceBetween>
            }
          >
            Profiles
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find resources"
            filteringAriaLabel="Find resources"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="profiles"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deletingProfile && (
        <DeleteResourceModal
          label="profile"
          title="Profile"
          name={deletingProfile.name}
          isDeleting={deleteProfile.isPending}
          deleteResource={() => deleteProfile.mutateAsync(deletingProfile.id)}
          onDismiss={() => setDeletingProfile(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
