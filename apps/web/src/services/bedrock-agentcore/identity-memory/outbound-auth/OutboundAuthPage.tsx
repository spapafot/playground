import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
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
import { formatDateTime } from '../../../../utils/format';
import { currentSelection } from '../../components/current-selection';
import { DeleteResourcesModal } from '../components/DeleteResourcesModal';
import { HowItWorks } from '../components/HowItWorks';
import { formatUtcOffset, formatVendor } from '../identity-memory-format';
import { identityMemoryPaths } from '../identity-memory-paths';
import { useDeleteOAuthClients, useOAuthClients } from '../identity-memory-queries';
import type { OAuthClientSummary } from '../identity-memory-types';
import { TokenVaultContainer } from './TokenVaultContainer';
import { matchCountText } from '../../../../utils/match-count';

const ADD_LABEL = 'Add Outbound Auth';
/** API key providers are left out (their list is a stub), so every row is an OAuth client. */
const OAUTH_CLIENT_TYPE = 'OAuth client';

function columns(): TableProps.ColumnDefinition<OAuthClientSummary>[] {
  const offset = formatUtcOffset();
  return [
    {
      id: 'name',
      header: 'Name',
      cell: (client) => (
        <RouterLink href={identityMemoryPaths.oauthClient(client.name)}>{client.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    { id: 'arn', header: 'ARN', cell: (client) => client.arn, sortingField: 'arn' },
    { id: 'type', header: 'Type', cell: () => OAUTH_CLIENT_TYPE },
    {
      id: 'provider',
      header: 'Provider',
      cell: (client) => formatVendor(client.vendor),
      sortingField: 'vendor',
    },
    {
      id: 'updatedAt',
      header: `Last updated (UTC${offset})`,
      cell: (client) => formatDateTime(client.updatedAt),
      sortingField: 'updatedAt',
    },
    {
      id: 'createdAt',
      header: `Created date (UTC${offset})`,
      cell: (client) => formatDateTime(client.createdAt),
      sortingField: 'createdAt',
    },
  ];
}

function matchesClient(client: OAuthClientSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [client.name, client.arn, formatVendor(client.vendor)].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

function AuthPart({ createText, invokeText }: { createText: string; invokeText: string }) {
  return (
    <SpaceBetween size="s">
      <Box variant="p">
        <Box variant="span" fontWeight="bold">
          Create and Integrate:
        </Box>{' '}
        {createText}
      </Box>
      <Box variant="p">
        <Box variant="span" fontWeight="bold">
          Invoke:
        </Box>{' '}
        {invokeText}
      </Box>
    </SpaceBetween>
  );
}

/** Outbound Auth, from 10-outbound-auth.html: the OAuth clients and the token vault key. */
export function OutboundAuthPage() {
  const navigate = useNavigate();
  const { data: clients, error, isPending, isFetching, refetch } = useOAuthClients();
  const deleteClients = useDeleteOAuthClients();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingClient, setDeletingClient] = useState<OAuthClientSummary | null>(null);

  function openAddForm(): void {
    navigate(identityMemoryPaths.addOAuthClient);
  }

  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(clients ?? [], {
      filtering: {
        filteringFunction: matchesClient,
        empty: (
          <EmptyState
            title="No Outbound Auth available"
            description=""
            action={<Button onClick={openAddForm}>{ADD_LABEL}</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No Outbound Auth matches the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'createdAt' }, isDescending: true },
      },
      pagination: { pageSize },
      selection: { trackBy: 'name' },
    });
  const [selected] = currentSelection(clients, collectionProps.selectedItems, ({ name }) => name);

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Outbound Auth" />}>
          Outbound Auth
        </Header>
      }
    >
      <SpaceBetween size="l">
        <HowItWorks
          steps={[
            {
              title: 'Inbound Auth',
              description: (
                <AuthPart
                  createText="Create an Inbound Auth that authenticates and authorizes the caller to get access to an agent, tool, runtime, or Gateway. You can configure using either IAM or JSON web tokens (for example, OAuth tokens) from your identity provider."
                  invokeText="Provide the OAuth2 JWT access token associated with the user you're representing."
                />
              ),
            },
            {
              title: 'Outbound Auth',
              description: (
                <AuthPart
                  createText="Create an Outbound Auth using either an API key or an OAuth client that allows a runtime or Gateway access to downstream resources. You can use the Outbound Auth ARN in your runtime code."
                  invokeText="No action required."
                />
              ),
            },
          ]}
        />
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="Outbound Auth"
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={columns()}
          variant="container"
          resizableColumns
          selectionType="single"
          trackBy="name"
          loading={isPending}
          loadingText="Loading Outbound Auth"
          ariaLabels={{
            selectionGroupLabel: 'Outbound Auth selection',
            itemSelectionLabel: (_selection, client) => `Select ${client.name}`,
            tableLabel: 'Outbound Auth',
          }}
          header={
            <Header
              counter={`(${clients?.length ?? 0})`}
              info={<InfoLink topic="Outbound Auth" />}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh Outbound Auth"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <Button disabled={!selected} onClick={() => setDeletingClient(selected ?? null)}>
                    Delete
                  </Button>
                  <Button
                    disabled={!selected}
                    onClick={() =>
                      selected && navigate(identityMemoryPaths.editOAuthClient(selected.name))
                    }
                  >
                    Edit
                  </Button>
                  {/* The console's menu also offers API keys, left out (their list is a stub) */}
                  <ButtonDropdown
                    variant="primary"
                    items={[{ id: 'oauth-client', text: 'OAuth client' }]}
                    onItemClick={openAddForm}
                  >
                    {ADD_LABEL}
                  </ButtonDropdown>
                </SpaceBetween>
              }
            >
              Outbound Auth
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find Outbound Auth"
              filteringAriaLabel="Find Outbound Auth"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="Outbound Auth"
              onPageSizeChange={setPageSize}
            />
          }
        />
        <TokenVaultContainer />
      </SpaceBetween>
      {deletingClient && (
        <DeleteResourcesModal
          resources={[{ key: deletingClient.name, name: deletingClient.name }]}
          labels={['OAuth client', 'OAuth clients']}
          title="OAuth client"
          isDeleting={deleteClients.isPending}
          deleteResources={(names) => deleteClients.mutateAsync(names)}
          onDismiss={() => setDeletingClient(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </ContentLayout>
  );
}
