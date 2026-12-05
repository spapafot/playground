import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { RdsStatusIndicator } from '../components/RdsStatusIndicator';
import { matchesCountText, NoMatch, PAGINATION_LABELS } from '../groups/components/table-parts';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useDbInstances } from '../rds-queries';
import type { DbInstance } from '../rds-types';
import { CertificateAuthoritiesTable } from './CertificateAuthoritiesTable';
import { useCertificateAuthorities } from './operations-queries';
import type { CertificateAuthority } from './operations-types';
import { RotateCertificateModal, type RotationTiming } from './RotateCertificateModal';

const RESOURCE_LABEL = 'databases';
const PAGE_DESCRIPTION =
  'Rotate the certificate authority (CA) of your DB instances, and choose the CA that new DB instances use.';
// PendingModifiedValues member a scheduled rotation waits in
const PENDING_CA_KEY = 'CACertificateIdentifier';

function scheduledCertificate(instance: DbInstance): string {
  const pending = instance.pendingModifiedValues[PENDING_CA_KEY];
  return typeof pending === 'string' ? pending : EMPTY_VALUE;
}

function columnDefinitions(
  certificates: readonly CertificateAuthority[],
): TableProps.ColumnDefinition<DbInstance>[] {
  const validTillOf = (instance: DbInstance) =>
    certificates.find((certificate) => certificate.id === instance.caCertificateIdentifier)
      ?.validTill ?? null;
  return [
    {
      id: 'id',
      header: 'DB identifier',
      cell: (instance) => (
        <RouterLink href={rdsPaths.instance(instance.id)}>{instance.id}</RouterLink>
      ),
      sortingField: 'id',
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (instance) => <RdsStatusIndicator status={instance.status} />,
      sortingField: 'status',
    },
    {
      id: 'engine',
      header: 'Engine',
      cell: (instance) => formatEngine(instance.engine),
      sortingField: 'engine',
    },
    {
      id: 'certificateAuthority',
      header: 'Certificate authority',
      cell: (instance) => instance.caCertificateIdentifier ?? EMPTY_VALUE,
      sortingField: 'caCertificateIdentifier',
    },
    {
      id: 'certificateAuthorityDate',
      header: 'Certificate authority date',
      cell: (instance) => formatDateTime(validTillOf(instance)),
    },
    {
      id: 'certificateExpiration',
      header: 'DB instance certificate expiration date',
      cell: (instance) => formatDateTime(instance.certificateValidTill),
      sortingField: 'certificateValidTill',
    },
    {
      id: 'scheduled',
      header: 'Scheduled certificate authority',
      cell: scheduledCertificate,
    },
  ];
}

function matchesInstance(instance: DbInstance, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [instance.id, formatEngine(instance.engine), instance.caCertificateIdentifier ?? ''].some(
    (field) => field.toLowerCase().includes(searchText),
  );
}

function DatabasesTable({ certificates }: { certificates: readonly CertificateAuthority[] }) {
  const { data: instances, error, isPending, isFetching, refetch } = useDbInstances();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [timing, setTiming] = useState<RotationTiming | null>(null);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(instances ?? [], {
      filtering: {
        filteringFunction: matchesInstance,
        empty: <EmptyState title="No databases" description="You don't have any DB instances." />,
        noMatch: (
          <NoMatch resourceLabel={RESOURCE_LABEL} onClear={() => actions.setFiltering('')} />
        ),
      },
      pagination: { pageSize },
      sorting: { defaultState: { sortingColumn: { sortingField: 'id' } } },
      selection: { trackBy: 'id', keepSelection: true },
    });
  // The selection keeps the row it had; the list's fresh copy has the current CA
  const selectedId = collectionProps.selectedItems?.[0]?.id;
  const selected = instances?.find((instance) => instance.id === selectedId);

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
        columnDefinitions={columnDefinitions(certificates)}
        variant="container"
        wrapLines
        selectionType="single"
        trackBy="id"
        loading={isPending}
        loadingText="Loading databases"
        ariaLabels={{
          selectionGroupLabel: 'Database selection',
          itemSelectionLabel: (_selection, instance) => `Select ${instance.id}`,
          tableLabel: 'Databases',
        }}
        header={
          <Header
            counter={`(${instances?.length ?? 0})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh databases"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button disabled={!selected} onClick={() => setTiming('schedule')}>
                  Schedule
                </Button>
                <Button variant="primary" disabled={!selected} onClick={() => setTiming('now')}>
                  Apply now
                </Button>
              </SpaceBetween>
            }
          >
            Databases
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Filter databases"
            filteringAriaLabel="Filter databases"
            countText={matchesCountText(filteredItemsCount)}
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
      {timing && selected && (
        <RotateCertificateModal
          instance={selected}
          timing={timing}
          certificates={certificates}
          onDismiss={() => setTiming(null)}
        />
      )}
    </SpaceBetween>
  );
}

/**
 * Built without a capture, from the AWS documentation ("Schedule", "Apply now") and console
 * conventions; Playground lists every DB instance (docs/screens/rds-operations.md).
 */
export function CertificateUpdatePage() {
  const certificates = useCertificateAuthorities();
  return (
    <SpaceBetween size="l">
      <Header variant="h1" description={PAGE_DESCRIPTION}>
        Certificate update
      </Header>
      <DatabasesTable certificates={certificates.data ?? []} />
      <CertificateAuthoritiesTable query={certificates} />
    </SpaceBetween>
  );
}
