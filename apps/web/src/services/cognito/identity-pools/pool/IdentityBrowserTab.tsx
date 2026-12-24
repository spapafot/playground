import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { matchCountText } from '../../../../utils/match-count';
import { formatCognitoTimeAgo } from '../../cognito-format';
import type { Identity, IdentityPoolDetail } from '../identity-pool-types';
import { identityPoolsPaths } from '../identity-pools-paths';
import { useIdentities } from '../identity-pools-queries';
import { DeleteIdentitiesModal } from './DeleteIdentitiesModal';

const GUEST_TEXT = 'Guest';

function identityColumns(poolId: string): TableProps.ColumnDefinition<Identity>[] {
  return [
    {
      id: 'id',
      header: 'Identity ID',
      cell: (identity) => (
        <RouterLink href={identityPoolsPaths.identity(poolId, identity.id)}>
          {identity.id}
        </RouterLink>
      ),
      sortingField: 'id',
      isRowHeader: true,
    },
    {
      id: 'logins',
      header: 'Linked logins',
      cell: (identity) => identity.logins.join(', ') || GUEST_TEXT,
    },
    {
      id: 'creationDate',
      header: 'Created time',
      cell: (identity) => formatCognitoTimeAgo(identity.creationDate),
      sortingField: 'creationDate',
    },
    {
      id: 'lastModifiedDate',
      header: 'Last updated time',
      cell: (identity) => formatCognitoTimeAgo(identity.lastModifiedDate),
      sortingField: 'lastModifiedDate',
    },
  ];
}

function matchesIdentity(identity: Identity, filteringText: string): boolean {
  const text = filteringText.trim().toLowerCase();
  return [identity.id, ...identity.logins].some((value) => value.toLowerCase().includes(text));
}

/** The API lists identities in pages and cannot search, so the filter covers what is loaded. */
export function IdentityBrowserTab({ pool }: { pool: IdentityPoolDetail }) {
  const query = useIdentities(pool.id);
  const identities = query.data?.pages.flatMap((page) => page.identities) ?? [];
  const [deletingIds, setDeletingIds] = useState<string[] | null>(null);
  const { items, actions, collectionProps, filterProps, filteredItemsCount } = useCollection(
    identities,
    {
      filtering: {
        filteringFunction: matchesIdentity,
        empty: (
          <EmptyState
            title="No identities"
            description="Your identity pool creates an identity when a user of your app asks for credentials."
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
      sorting: {},
      selection: { trackBy: 'id' },
    },
  );
  const selectedIds = (collectionProps.selectedItems ?? [])
    .map((identity) => identity.id)
    .filter((id) => identities.some((identity) => identity.id === id));

  return (
    <>
      <SpaceBetween size="m">
        {query.error && (
          <ResourceErrorAlert
            error={query.error}
            resourceLabel="identities"
            onRetry={() => void query.refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={identityColumns(pool.id)}
          selectionType="multi"
          trackBy="id"
          resizableColumns
          loading={query.isPending}
          loadingText="Loading identities"
          enableKeyboardNavigation
          ariaLabels={{
            selectionGroupLabel: 'Items selection',
            allItemsSelectionLabel: () => 'Select all identities',
            itemSelectionLabel: (_selection, identity) => `Select ${identity.id}`,
            tableLabel: 'Identities',
          }}
          header={
            <Header
              variant="h2"
              counter={`(${identities.length}${query.hasNextPage ? '+' : ''})`}
              info={<InfoLink topic="Identities" />}
              description="View and delete the identities of the users and guests that your identity pool issued credentials to."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh identities"
                    loading={query.isRefetching}
                    onClick={() => void query.refetch()}
                  />
                  <Button
                    disabled={selectedIds.length === 0}
                    onClick={() => setDeletingIds(selectedIds)}
                  >
                    Delete
                  </Button>
                </SpaceBetween>
              }
            >
              Identities
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find identities"
              filteringAriaLabel="Find identities"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          footer={
            query.hasNextPage ? (
              <Button loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                Load more identities
              </Button>
            ) : undefined
          }
        />
      </SpaceBetween>
      {deletingIds && (
        <DeleteIdentitiesModal
          poolId={pool.id}
          identityIds={deletingIds}
          onDismiss={() => setDeletingIds(null)}
          onDeleted={() => {
            setDeletingIds(null);
            actions.setSelectedItems([]);
          }}
        />
      )}
    </>
  );
}
