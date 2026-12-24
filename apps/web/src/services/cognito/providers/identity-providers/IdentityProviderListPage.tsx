import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../../api/client';
import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { formatCognitoDateTime } from '../../cognito-format';
import { PoolNotFoundState } from '../../components/PoolNotFoundState';
import { findSelectedRow } from '../../selected-row';
import { providersPaths } from '../providers-paths';
import { useIdentityProviders } from '../providers-queries';
import type { IdentityProviderSummary } from '../providers-types';
import { DeleteIdentityProviderModal } from './DeleteIdentityProviderModal';
import { providerTypeLabel } from './provider-options';
import { SigningCertificateModal } from './SigningCertificateModal';
import { matchCountText } from '../../../../utils/match-count';

const DESCRIPTION =
  'Your app users can sign-in through external social identity providers like Facebook, ' +
  'Google, Amazon, or Apple, and through your on-prem directories via SAML or Open ID Connect.';

// The dialog keeps the name itself: the refreshed list drops the provider, and with it the
// selection, before the delete reports its success
type OpenModal = { kind: 'delete'; providerName: string } | { kind: 'certificate' } | null;

function columnDefinitions(poolId: string): TableProps.ColumnDefinition<IdentityProviderSummary>[] {
  return [
    {
      id: 'providerName',
      header: 'Identity provider',
      cell: (provider) => (
        <RouterLink href={providersPaths.provider(poolId, provider.providerName)}>
          {provider.providerName}
        </RouterLink>
      ),
      sortingField: 'providerName',
      isRowHeader: true,
    },
    {
      id: 'providerType',
      header: 'Identity provider type',
      cell: (provider) => providerTypeLabel(provider.providerType),
      sortingField: 'providerType',
    },
    {
      id: 'creationDate',
      header: 'Created time',
      cell: (provider) => formatCognitoDateTime(provider.creationDate),
      sortingField: 'creationDate',
    },
    {
      id: 'lastModifiedDate',
      header: 'Last updated time',
      cell: (provider) => formatCognitoDateTime(provider.lastModifiedDate),
      sortingField: 'lastModifiedDate',
    },
  ];
}

function matchesProvider(provider: IdentityProviderSummary, filteringText: string): boolean {
  return provider.providerName.toLowerCase().includes(filteringText.trim().toLowerCase());
}

/** Capture admin/cognito/10-social-and-custom-providers. */
export function IdentityProviderListPage() {
  const { poolId = '' } = useParams();
  const navigate = useNavigate();
  const { data: providers, error, isPending, isFetching, refetch } = useIdentityProviders(poolId);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const addPath = providersPaths.addProvider(poolId);

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(providers ?? [], {
      filtering: {
        filteringFunction: matchesProvider,
        empty: (
          <EmptyState
            title="No identity providers"
            description="No identity providers to display."
            action={<Button onClick={() => navigate(addPath)}>Add identity provider</Button>}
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
      sorting: { defaultState: { sortingColumn: { sortingField: 'providerName' } } },
      selection: { trackBy: 'providerName' },
    });

  if (isNotFound(error)) return <PoolNotFoundState poolId={poolId} />;

  const selectedProvider = findSelectedRow(
    providers,
    collectionProps.selectedItems,
    'providerName',
  );

  return (
    <ContentLayout header={<Header variant="h1">Social and custom providers</Header>}>
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="identity providers"
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={columnDefinitions(poolId)}
          variant="container"
          selectionType="single"
          trackBy="providerName"
          loading={isPending}
          loadingText="Loading identity providers"
          enableKeyboardNavigation
          ariaLabels={{
            selectionGroupLabel: 'Items selection',
            itemSelectionLabel: (_selection, provider) => `Select ${provider.providerName}`,
            tableLabel: 'Federated identity provider sign-in',
          }}
          header={
            <Header
              variant="h2"
              counter={`(${providers?.length ?? 0})`}
              info={<InfoLink topic="Federated identity provider sign-in" />}
              description={DESCRIPTION}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh identity providers"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <Button
                    disabled={!selectedProvider}
                    onClick={() =>
                      selectedProvider &&
                      setOpenModal({ kind: 'delete', providerName: selectedProvider.providerName })
                    }
                  >
                    Delete
                  </Button>
                  <Button onClick={() => setOpenModal({ kind: 'certificate' })}>
                    View signing certificate
                  </Button>
                  <Button variant="primary" onClick={() => navigate(addPath)}>
                    Add identity provider
                  </Button>
                </SpaceBetween>
              }
            >
              Federated identity provider sign-in
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Search identity providers by name"
              filteringAriaLabel="Search identity providers by name"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={<Pagination {...paginationProps} />}
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="identity providers"
              onPageSizeChange={setPageSize}
            />
          }
        />
      </SpaceBetween>
      {openModal?.kind === 'delete' && (
        <DeleteIdentityProviderModal
          poolId={poolId}
          providerName={openModal.providerName}
          onDismiss={() => setOpenModal(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
      {openModal?.kind === 'certificate' && (
        <SigningCertificateModal poolId={poolId} onDismiss={() => setOpenModal(null)} />
      )}
    </ContentLayout>
  );
}
