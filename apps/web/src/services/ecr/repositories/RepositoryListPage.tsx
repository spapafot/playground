import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { matchCountText } from '../../../utils/match-count';
import { formatSelectionCounter } from '../../../utils/table-text';
import { formatEcrDateTime, formatEncryptionType, formatTagMutability } from '../ecr-format';
import { ecrPaths } from '../ecr-paths';
import { useRepositories } from '../ecr-queries';
import type { RepositorySummary } from '../ecr-types';
import { PushCommandsModal } from '../PushCommandsModal';
import { DeleteRepositoryModal } from './DeleteRepositoryModal';

// The dialogs hold the repository's name: the refreshed list drops the row of a deleted one
type OpenModal = { kind: 'push-commands' | 'delete'; repositoryName: string } | null;
type ActionId = 'edit' | 'lifecycle' | 'permissions' | 'tags';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<RepositorySummary>[] = [
  {
    id: 'name',
    header: 'Repository name',
    cell: (repository) => (
      <RouterLink href={ecrPaths.repository(repository.name)}>{repository.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'uri',
    header: 'URI',
    cell: (repository) => <CopyableValue label={repository.uri} value={repository.uri} />,
  },
  {
    id: 'createdAt',
    header: 'Created at',
    cell: (repository) => formatEcrDateTime(repository.createdAt),
    sortingField: 'createdAt',
    // Wide enough for the console's one-line dates; the URI wraps instead
    width: 330,
  },
  {
    id: 'tagMutability',
    header: 'Tag immutability',
    cell: (repository) => formatTagMutability(repository),
  },
  {
    id: 'encryptionType',
    header: 'Encryption type',
    cell: (repository) => formatEncryptionType(repository.encryptionType),
  },
];

function matchesRepository(repository: RepositorySummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [repository.name, repository.uri].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

export function RepositoryListPage() {
  const { data: repositories, error, isPending, isFetching, refetch } = useRepositories();
  const navigate = useNavigate();
  const [openModal, setOpenModal] = useState<OpenModal>(null);

  // The capture has no pagination and no preferences, so the whole list shows at once
  const { items, actions, collectionProps, filterProps, filteredItemsCount } = useCollection(
    repositories ?? [],
    {
      filtering: {
        filteringFunction: matchesRepository,
        empty: (
          <EmptyState
            title="No repositories"
            description="No repositories to display."
            action={
              <Button onClick={() => navigate(ecrPaths.createRepository)}>Create repository</Button>
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No repositories match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
      selection: { trackBy: 'name' },
    },
  );

  const selected = collectionProps.selectedItems?.[0];

  function openModalForSelected(kind: 'push-commands' | 'delete'): void {
    if (selected) setOpenModal({ kind, repositoryName: selected.name });
  }

  function runAction(actionId: ActionId): void {
    if (!selected) return;
    if (actionId === 'edit') navigate(ecrPaths.editRepository(selected.name));
    else navigate(ecrPaths.repository(selected.name, actionId));
  }

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="repositories"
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
        wrapLines
        selectionType="single"
        trackBy="name"
        loading={isPending}
        loadingText="Loading repositories"
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Repository selection',
          itemSelectionLabel: (_selection, repository) => `Select ${repository.name}`,
          tableLabel: 'Private repositories',
        }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={formatSelectionCounter(repositories?.length ?? 0, selected !== undefined)}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="refresh repositories"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button disabled={!selected} onClick={() => openModalForSelected('push-commands')}>
                  View push commands
                </Button>
                <Button disabled={!selected} onClick={() => openModalForSelected('delete')}>
                  Delete
                </Button>
                <ButtonDropdown
                  disabled={!selected}
                  items={[
                    { id: 'edit', text: 'Edit' },
                    { id: 'lifecycle', text: 'Lifecycle policy' },
                    { id: 'permissions', text: 'Permissions' },
                    { id: 'tags', text: 'Repository tags' },
                  ]}
                  onItemClick={({ detail }) => runAction(detail.id as ActionId)}
                >
                  Actions
                </ButtonDropdown>
                <Button variant="primary" onClick={() => navigate(ecrPaths.createRepository)}>
                  Create repository
                </Button>
              </SpaceBetween>
            }
          >
            Private repositories
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find repositories"
            filteringAriaLabel="Find repositories"
            countText={matchCountText(filteredItemsCount)}
          />
        }
      />
      {openModal?.kind === 'push-commands' && (
        <PushCommandsModal
          repositoryName={openModal.repositoryName}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteRepositoryModal
          repositoryName={openModal.repositoryName}
          onDismiss={() => setOpenModal(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
