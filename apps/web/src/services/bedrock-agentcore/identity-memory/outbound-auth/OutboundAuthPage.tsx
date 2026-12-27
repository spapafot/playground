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

import { DeleteResourceModal } from '../../../../components/DeleteResourceModal';
import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { matchCountText } from '../../../../utils/match-count';
import { currentSelection } from '../../components/current-selection';
import { ConsentPortalsTable } from '../../consent-portals/ConsentPortalsTable';
import { identityPaths } from '../../identity/identity-paths';
import { useApiKeys, useDeleteApiKey } from '../../identity/identity-queries';
import { WorkloadIdentitiesTable } from '../../identity/WorkloadIdentitiesTable';
import { DeleteResourcesModal } from '../components/DeleteResourcesModal';
import { HowItWorks } from '../components/HowItWorks';
import { formatUtcOffset, formatVendor } from '../identity-memory-format';
import { identityMemoryPaths } from '../identity-memory-paths';
import { useDeleteOAuthClients, useOAuthClients } from '../identity-memory-queries';
import type { OAuthClientSummary } from '../identity-memory-types';
import { TokenVaultContainer } from './TokenVaultContainer';

const ADD_LABEL = 'Add Outbound Auth';

type OutboundAuthType = 'OAuth client' | 'API key';

interface OutboundAuth extends OAuthClientSummary {
  type: OutboundAuthType;
}

const FORM_PATHS: Record<OutboundAuthType, string> = {
  'OAuth client': identityMemoryPaths.addOAuthClient,
  'API key': identityPaths.addApiKey,
};

function detailsPath({ type, name }: OutboundAuth): string {
  return type === 'API key' ? identityPaths.apiKey(name) : identityMemoryPaths.oauthClient(name);
}

function editPath({ type, name }: OutboundAuth): string {
  return type === 'API key'
    ? identityPaths.editApiKey(name)
    : identityMemoryPaths.editOAuthClient(name);
}

/** The OAuth clients and the API keys in one list. One kind still shows when the other fails. */
function useOutboundAuth() {
  const clients = useOAuthClients();
  const apiKeys = useApiKeys();
  const items: OutboundAuth[] = [
    ...(clients.data ?? []).map((client) => ({ ...client, type: 'OAuth client' as const })),
    ...(apiKeys.data ?? []).map((key) => ({ ...key, vendor: null, type: 'API key' as const })),
  ];
  return {
    items,
    error: clients.error ?? apiKeys.error,
    isPending: clients.isPending || apiKeys.isPending,
    isFetching: clients.isFetching || apiKeys.isFetching,
    refetch: () => Promise.all([clients.refetch(), apiKeys.refetch()]),
  };
}

function DeleteOutboundAuthModal({
  auth,
  onDismiss,
}: {
  auth: OutboundAuth;
  onDismiss: () => void;
}) {
  const deleteClients = useDeleteOAuthClients();
  const deleteApiKey = useDeleteApiKey();
  if (auth.type === 'API key') {
    return (
      <DeleteResourceModal
        resourceType="API key"
        name={auth.name}
        deletion={deleteApiKey}
        variables={auth.name}
        onDismiss={onDismiss}
      />
    );
  }
  return (
    <DeleteResourcesModal
      resources={[{ key: auth.name, name: auth.name }]}
      labels={['OAuth client', 'OAuth clients']}
      title="OAuth client"
      isDeleting={deleteClients.isPending}
      deleteResources={(names) => deleteClients.mutateAsync(names)}
      onDismiss={onDismiss}
    />
  );
}

function columns(): TableProps.ColumnDefinition<OutboundAuth>[] {
  const offset = formatUtcOffset();
  return [
    {
      id: 'name',
      header: 'Name',
      cell: (auth) => <RouterLink href={detailsPath(auth)}>{auth.name}</RouterLink>,
      sortingField: 'name',
      isRowHeader: true,
    },
    { id: 'arn', header: 'ARN', cell: (auth) => auth.arn, sortingField: 'arn' },
    { id: 'type', header: 'Type', cell: (auth) => auth.type, sortingField: 'type' },
    {
      id: 'provider',
      header: 'Provider',
      cell: (auth) => (auth.vendor ? formatVendor(auth.vendor) : EMPTY_VALUE),
      sortingField: 'vendor',
    },
    {
      id: 'updatedAt',
      header: `Last updated (UTC${offset})`,
      cell: (auth) => formatDateTime(auth.updatedAt),
      sortingField: 'updatedAt',
    },
    {
      id: 'createdAt',
      header: `Created date (UTC${offset})`,
      cell: (auth) => formatDateTime(auth.createdAt),
      sortingField: 'createdAt',
    },
  ];
}

function matchesAuth({ name, arn, type, vendor }: OutboundAuth, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  const provider = vendor ? formatVendor(vendor) : '';
  return [name, arn, type, provider].some((field) => field.toLowerCase().includes(searchText));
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

/**
 * Outbound Auth, from 10-outbound-auth.html: the OAuth clients, the API keys, the consent portals
 * and the token vault key. The workload identities are built without a capture.
 */
export function OutboundAuthPage() {
  const navigate = useNavigate();
  const { items: auths, error, isPending, isFetching, refetch } = useOutboundAuth();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingAuth, setDeletingAuth] = useState<OutboundAuth | null>(null);
  /** The same menu in the header and in the empty table. */
  const addMenu = (variant: 'primary' | 'normal') => (
    <ButtonDropdown
      variant={variant}
      items={Object.keys(FORM_PATHS).map((type) => ({ id: type, text: type }))}
      onItemClick={({ detail }) => navigate(FORM_PATHS[detail.id as OutboundAuthType])}
    >
      {ADD_LABEL}
    </ButtonDropdown>
  );

  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(auths, {
      filtering: {
        filteringFunction: matchesAuth,
        empty: (
          <EmptyState
            title="No Outbound Auth available"
            description=""
            action={addMenu('normal')}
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
      // An OAuth client and an API key can have the same name
      selection: { trackBy: 'arn' },
    });
  const [selected] = currentSelection(auths, collectionProps.selectedItems, ({ arn }) => arn);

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
          trackBy="arn"
          loading={isPending}
          loadingText="Loading Outbound Auth"
          ariaLabels={{
            selectionGroupLabel: 'Outbound Auth selection',
            itemSelectionLabel: (_selection, auth) => `Select ${auth.name}`,
            tableLabel: 'Outbound Auth',
          }}
          header={
            <Header
              counter={`(${auths.length})`}
              info={<InfoLink topic="Outbound Auth" />}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh Outbound Auth"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <Button disabled={!selected} onClick={() => setDeletingAuth(selected ?? null)}>
                    Delete
                  </Button>
                  <Button
                    disabled={!selected}
                    onClick={() => selected && navigate(editPath(selected))}
                  >
                    Edit
                  </Button>
                  {addMenu('primary')}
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
        <ConsentPortalsTable />
        <WorkloadIdentitiesTable />
        <TokenVaultContainer />
      </SpaceBetween>
      {deletingAuth && (
        <DeleteOutboundAuthModal auth={deletingAuth} onDismiss={() => setDeletingAuth(null)} />
      )}
    </ContentLayout>
  );
}
