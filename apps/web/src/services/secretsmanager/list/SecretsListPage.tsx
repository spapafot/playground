import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import CollectionPreferences from '@cloudscape-design/components/collection-preferences';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatLastUpdated, formatUtcDate, formatUtcDateTime } from '../secretsmanager-format';
import { secretsManagerPaths } from '../secretsmanager-paths';
import { useSecrets } from '../secretsmanager-queries';
import type { SecretSummary } from '../secretsmanager-types';
import { matchesSecret } from './secrets-filter';
import { matchCountText } from '../../../utils/match-count';

const PAGE_SIZE_OPTIONS = [10, 25, 50];
const STORE_ITEM_ID = 'store';
const FILTER_PLACEHOLDER =
  'Filter secrets by name, description, tag key, tag value, owning service or primary Region';

interface ListPreferences {
  pageSize: number;
  /** Lists the secrets scheduled for deletion too (IncludePlannedDeletion). */
  showDeleted: boolean;
}

type DateField = 'lastAccessedDate' | 'createdDate' | 'deletedDate';

// ISO 8601 strings sort as text; a missing date sorts first
function byDate(field: DateField): (left: SecretSummary, right: SecretSummary) => number {
  return (left, right) => (left[field] ?? '').localeCompare(right[field] ?? '');
}

// Built once: the table finds the active sorting column by its comparator's identity, so new
// comparators on every render would lose the sort state
const BY_LAST_ACCESSED = byDate('lastAccessedDate');
const BY_CREATED = byDate('createdDate');
const BY_DELETED = byDate('deletedDate');

function SecretNameCell({ secret }: { secret: SecretSummary }) {
  const link = (
    <RouterLink href={secretsManagerPaths.secret(secret.name)}>{secret.name}</RouterLink>
  );
  if (!secret.deletedDate) return link;
  return (
    <SpaceBetween size="xxxs">
      {link}
      <StatusIndicator type="warning">Scheduled for deletion</StatusIndicator>
    </SpaceBetween>
  );
}

function columnDefinitions(showDeleted: boolean): TableProps.ColumnDefinition<SecretSummary>[] {
  return [
    {
      id: 'name',
      header: 'Secret name',
      cell: (secret) => <SecretNameCell secret={secret} />,
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'description',
      header: 'Description',
      cell: (secret) => secret.description || EMPTY_VALUE,
      sortingField: 'description',
    },
    {
      id: 'lastAccessedDate',
      header: 'Last retrieved (UTC)',
      cell: (secret) => formatUtcDate(secret.lastAccessedDate),
      sortingComparator: BY_LAST_ACCESSED,
    },
    {
      id: 'createdDate',
      header: 'Created on (UTC)',
      cell: (secret) => formatUtcDateTime(secret.createdDate),
      sortingComparator: BY_CREATED,
    },
    ...(showDeleted
      ? [
          {
            id: 'deletedDate',
            header: 'Deleted on (UTC)',
            cell: (secret: SecretSummary) => formatUtcDateTime(secret.deletedDate),
            sortingComparator: BY_DELETED,
          },
        ]
      : []),
  ];
}

export function SecretsListPage() {
  const navigate = useNavigate();
  const [preferences, setPreferences] = useState<ListPreferences>({
    pageSize: DEFAULT_PAGE_SIZE,
    showDeleted: false,
  });
  const {
    data: secrets,
    error,
    isPending,
    isFetching,
    dataUpdatedAt,
    refetch,
  } = useSecrets(preferences.showDeleted);
  const storeSecretButton = (
    <Button onClick={() => navigate(secretsManagerPaths.storeSecret)}>Store a new secret</Button>
  );

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(secrets ?? [], {
      filtering: {
        filteringFunction: matchesSecret,
        // Captured: the console's empty list has a title and the button, no description
        empty: (
          <Box textAlign="center" color="inherit" padding={{ vertical: 'm' }}>
            <SpaceBetween size="xs">
              <Box variant="strong" color="inherit">
                No secrets
              </Box>
              {storeSecretButton}
            </SpaceBetween>
          </Box>
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No secrets match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize: preferences.pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
    });

  const secretCount = secrets?.length ?? 0;

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel="secrets" onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions(preferences.showDeleted)}
        variant="full-page"
        stickyHeader
        resizableColumns
        wrapLines
        trackBy="arn"
        loading={isPending}
        loadingText="Loading secrets"
        enableKeyboardNavigation
        ariaLabels={{ tableLabel: 'secrets table selection' }}
        header={
          <Header
            variant="awsui-h1-sticky"
            counter={secretCount > 0 ? `(${secretCount})` : undefined}
            description={
              dataUpdatedAt > 0 ? `Last updated ${formatLastUpdated(dataUpdatedAt)}` : undefined
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh secrets list"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <ButtonDropdown
                  variant="primary"
                  ariaLabel="Create a secret or a cross-account replica"
                  items={[{ id: STORE_ITEM_ID, text: 'Store a new secret' }]}
                  onItemClick={({ detail }) => {
                    if (detail.id === STORE_ITEM_ID) navigate(secretsManagerPaths.storeSecret);
                  }}
                >
                  Create
                </ButtonDropdown>
              </SpaceBetween>
            }
          >
            Secrets
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={FILTER_PLACEHOLDER}
            filteringAriaLabel={FILTER_PLACEHOLDER}
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={
          <Pagination
            {...paginationProps}
            ariaLabels={{
              nextPageLabel: 'Next page',
              previousPageLabel: 'Previous page',
              pageLabel: (pageNumber) => `Page ${pageNumber}`,
            }}
          />
        }
        preferences={
          <CollectionPreferences
            title="Preferences"
            confirmLabel="Confirm"
            cancelLabel="Cancel"
            preferences={{ pageSize: preferences.pageSize, custom: preferences.showDeleted }}
            pageSizePreference={{
              title: 'Page size',
              options: PAGE_SIZE_OPTIONS.map((value) => ({ value, label: `${value} secrets` })),
            }}
            customPreference={(showDeleted: boolean, setShowDeleted: (value: boolean) => void) => (
              <Toggle
                checked={showDeleted}
                onChange={({ detail }) => setShowDeleted(detail.checked)}
              >
                Show secrets scheduled for deletion
              </Toggle>
            )}
            onConfirm={({ detail }) =>
              setPreferences({
                pageSize: detail.pageSize ?? DEFAULT_PAGE_SIZE,
                showDeleted: detail.custom === true,
              })
            }
          />
        }
      />
    </SpaceBetween>
  );
}
