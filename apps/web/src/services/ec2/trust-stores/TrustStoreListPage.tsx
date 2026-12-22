import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { useEc2Collection } from '../components/use-ec2-collection';
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { ColumnPreferences, useListPreferences } from '../load-balancers/ColumnPreferences';
import type { TrustStoreSummary } from './trust-stores-api';
import { useTrustStores } from './trust-stores-queries';
import { DeleteTrustStoreModal, TrustStoreStatus } from './TrustStoreParts';

const REGION = 'us-east-1';

const COLUMNS: TableProps.ColumnDefinition<TrustStoreSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (item) => <RouterLink href={ec2Paths.trustStore(item.name)}>{item.name}</RouterLink>,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'arn',
    header: 'Trust store ARN',
    cell: (item) => <CopyableValue label="Trust store ARN" value={item.arn} />,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (item) => <TrustStoreStatus status={item.status} />,
    sortingField: 'status',
  },
  {
    id: 'certificates',
    header: 'Number of CA certificates',
    cell: (item) => formatValue(item.numberOfCaCertificates),
    sortingField: 'numberOfCaCertificates',
  },
  {
    id: 'revoked',
    header: 'Total revoked entries',
    cell: (item) => formatValue(item.totalRevokedEntries),
    sortingField: 'totalRevokedEntries',
  },
];

export function TrustStoreListPage() {
  const trustStores = useTrustStores();
  const navigate = useNavigate();
  const [deletingTrustStore, setDeletingTrustStore] = useState<TrustStoreSummary | undefined>();
  const [preferences, setPreferences] = useListPreferences(COLUMNS);
  const collection = useEc2Collection(trustStores.data, {
    filteringProperties: [
      {
        key: 'name',
        propertyLabel: 'Name',
        groupValuesLabel: 'Name values',
        operators: [':', '!:', '=', '!='],
      },
      {
        key: 'status',
        propertyLabel: 'Status',
        groupValuesLabel: 'Status values',
        operators: ['=', '!='],
      },
    ],
    filteringPlaceholder: 'Filter trust stores',
    empty: (
      <EmptyState
        title="No trust stores"
        description={`You don’t have any trust stores in ${REGION}`}
        action={
          <Button onClick={() => navigate(ec2Paths.createTrustStore)}>Create trust store</Button>
        }
      />
    ),
    trackBy: 'name',
    pageSize: preferences.pageSize,
    defaultSorting: { sortingColumn: { sortingField: 'name' } },
  });
  const selected = collection.collectionProps.selectedItems?.[0];

  return (
    <>
      <SpaceBetween size="m">
        {trustStores.error && (
          <ResourceErrorAlert
            error={trustStores.error}
            resourceLabel="trust stores"
            onRetry={() => void trustStores.refetch()}
          />
        )}
        <Table
          {...collection.collectionProps}
          items={collection.items}
          selectionType="single"
          variant="full-page"
          stickyHeader
          loading={trustStores.isPending && !trustStores.error}
          loadingText="Loading trust stores"
          columnDefinitions={COLUMNS}
          columnDisplay={preferences.contentDisplay}
          ariaLabels={{
            tableLabel: 'Trust stores',
            selectionGroupLabel: 'Trust stores selection',
            itemSelectionLabel: (_selection, item) => `Select ${item.name}`,
          }}
          header={
            <Header
              variant="awsui-h1-sticky"
              counter={trustStores.data ? `(${trustStores.data.length})` : undefined}
              info={<InfoLink topic="Trust stores" />}
              description="A trust store contains certificates and certificate authorities that you trust to identify clients."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh Trust stores"
                    onClick={() => void trustStores.refetch()}
                  />
                  <Button disabled={!selected} onClick={() => setDeletingTrustStore(selected)}>
                    Delete
                  </Button>
                  <Button variant="primary" onClick={() => navigate(ec2Paths.createTrustStore)}>
                    Create trust store
                  </Button>
                </SpaceBetween>
              }
            >
              Trust stores
            </Header>
          }
          filter={
            <PropertyFilter
              {...collection.propertyFilterProps}
              filteringAriaLabel="Filter trust stores by property or value"
            />
          }
          pagination={<Pagination {...collection.paginationProps} />}
          preferences={
            <ColumnPreferences
              columns={COLUMNS}
              resourceLabel="trust stores"
              preferences={preferences}
              onChange={setPreferences}
            />
          }
        />
      </SpaceBetween>
      {deletingTrustStore && (
        <DeleteTrustStoreModal
          trustStore={deletingTrustStore}
          onDismiss={() => setDeletingTrustStore(undefined)}
          onDeleted={() => collection.actions.setSelectedItems([])}
        />
      )}
    </>
  );
}
