import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { useModelNames } from '../components/use-model-names';
import { inferencePaths } from '../inference-paths';
import { useInferenceProfiles } from '../inference-queries';
import type { InferenceProfile } from '../inference-types';
import { DeleteInferenceProfilesModal } from './DeleteInferenceProfilesModal';
import { matchesProfile, profileColumns } from './profile-columns';
import { matchCountText } from '../../../../utils/match-count';
import { selectedRows } from '../../selected-rows';

const RESOURCE_LABEL = 'inference profiles';
const PAGINATION_LABELS = {
  nextPageLabel: 'Next page',
  previousPageLabel: 'Previous page',
  pageLabel: (pageNumber: number) => `Page ${pageNumber}`,
};

function NoMatch({ onClear }: { onClear: () => void }) {
  return (
    <EmptyState
      title="No matches"
      description="No inference profiles match the filter."
      action={<Button onClick={onClear}>Clear filter</Button>}
    />
  );
}

/** System-defined profiles: read only, no selection and no actions, as in the console. */
export function SystemProfilesTable() {
  const { data: profiles, error, isPending, refetch } = useInferenceProfiles('SYSTEM_DEFINED');
  const names = useModelNames();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const columns = profileColumns(names);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(profiles ?? [], {
      filtering: {
        filteringFunction: matchesProfile(names),
        empty: (
          <EmptyState
            title="No inference profiles"
            description="There are currently no resources."
          />
        ),
        noMatch: <NoMatch onClear={() => actions.setFiltering('')} />,
      },
      pagination: { pageSize },
      sorting: {},
    });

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
        columnDefinitions={[
          columns.name,
          columns.model,
          columns.description,
          columns.id,
          columns.arn,
          columns.regions,
        ]}
        variant="container"
        resizableColumns
        trackBy="id"
        loading={isPending}
        loadingText="Loading inference profiles"
        ariaLabels={{ tableLabel: 'System-defined inference profiles' }}
        header={
          <Header
            counter={`(${profiles?.length ?? 0})`}
            info={<InfoLink topic="System-defined inference profiles" />}
          >
            System-defined inference profiles
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find inference profiles"
            filteringAriaLabel="Find inference profiles"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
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

export function ApplicationProfilesTable() {
  const {
    data: profiles,
    error,
    isPending,
    isFetching,
    refetch,
  } = useInferenceProfiles('APPLICATION');
  const names = useModelNames();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingProfiles, setDeletingProfiles] = useState<readonly InferenceProfile[]>([]);
  const columns = profileColumns(names);
  const createButton = (
    <Button onClick={() => navigate(inferencePaths.createProfile)}>Create inference profile</Button>
  );
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(profiles ?? [], {
      filtering: {
        filteringFunction: matchesProfile(names),
        // "No base models" (sic) is the console's empty state for this table
        empty: (
          <EmptyState
            title="No base models"
            description="There are currently no resources."
            action={createButton}
          />
        ),
        noMatch: <NoMatch onClear={() => actions.setFiltering('')} />,
      },
      pagination: { pageSize },
      sorting: {},
      selection: { trackBy: 'id', keepSelection: true },
    });
  const selected = selectedRows(profiles, collectionProps.selectedItems, (profile) => profile.id);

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
        columnDefinitions={[
          columns.name,
          columns.model,
          columns.status,
          columns.description,
          columns.id,
          columns.arn,
          columns.regions,
          columns.createdAt,
          columns.updatedAt,
        ]}
        variant="container"
        resizableColumns
        selectionType="multi"
        trackBy="id"
        loading={isPending}
        loadingText="Loading inference profiles"
        ariaLabels={{
          selectionGroupLabel: 'Inference profile selection',
          allItemsSelectionLabel: () => 'Select all inference profiles',
          itemSelectionLabel: (_selection, profile) => `Select ${profile.name}`,
          tableLabel: 'Application inference profiles',
        }}
        header={
          <Header
            counter={`(${profiles?.length ?? 0})`}
            info={<InfoLink topic="Application inference profiles" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh application inference profiles"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={selected.length === 0}
                  onClick={() => setDeletingProfiles(selected)}
                >
                  Delete
                </Button>
                <Button variant="primary" onClick={() => navigate(inferencePaths.createProfile)}>
                  Create inference profile
                </Button>
              </SpaceBetween>
            }
          >
            Application inference profiles
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find inference profiles"
            filteringAriaLabel="Find inference profiles"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deletingProfiles.length > 0 && (
        <DeleteInferenceProfilesModal
          profiles={deletingProfiles}
          onDismiss={() => setDeletingProfiles([])}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
