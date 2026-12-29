import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useMemo, useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import {
  formatCertificateType,
  formatKeyAlgorithm,
  formatRenewalEligibility,
  statusDisplay,
} from '../acm-format';
import { acmPaths } from '../acm-paths';
import { useCertificates } from '../acm-queries';
import type { CertificateSummary } from '../acm-types';
import { CertificateStatusIndicator } from '../CertificateStatusIndicator';
import { type CertificateToDelete, DeleteCertificatesModal } from '../DeleteCertificatesModal';
import { PAGINATION_LABELS } from '../pagination-labels';
import { LastUpdated } from './LastUpdated';

const TITLE = 'Certificates';
const NOTHING_SELECTED_REASON = 'Select a certificate.';
const ONE_CERTIFICATE_REASON = 'Select one certificate.';
const NOT_IMPORTED_REASON = 'Only an imported certificate can be reimported.';

/** A certificate with its columns as text, so that the filter and the sorting see what is shown. */
interface CertificateRow {
  certificate: CertificateSummary;
  id: string;
  commonName: string;
  type: string;
  status: string;
  inUse: string;
  renewalEligibility: string;
  keyAlgorithm: string;
}

function toRow(certificate: CertificateSummary): CertificateRow {
  return {
    certificate,
    id: certificate.id,
    commonName: certificate.domainName || EMPTY_VALUE,
    type: formatCertificateType(certificate.type),
    status: statusDisplay(certificate.status).text,
    inUse: certificate.isInUse ? 'Yes' : 'No',
    renewalEligibility: formatRenewalEligibility(certificate.renewalEligibility),
    keyAlgorithm: formatKeyAlgorithm(certificate.keyAlgorithm),
  };
}

const FILTERING_PROPERTIES = [
  { key: 'id', propertyLabel: 'Certificate ID', groupValuesLabel: 'Certificate IDs' },
  { key: 'commonName', propertyLabel: 'Common name', groupValuesLabel: 'Common names' },
  { key: 'type', propertyLabel: 'Type', groupValuesLabel: 'Types' },
  { key: 'status', propertyLabel: 'Status', groupValuesLabel: 'Statuses' },
  { key: 'inUse', propertyLabel: 'In use', groupValuesLabel: 'In use values' },
  {
    key: 'renewalEligibility',
    propertyLabel: 'Renewal eligibility',
    groupValuesLabel: 'Renewal eligibility values',
  },
  { key: 'keyAlgorithm', propertyLabel: 'Key algorithm', groupValuesLabel: 'Key algorithms' },
];

const COLUMNS: TableProps.ColumnDefinition<CertificateRow>[] = [
  {
    id: 'certId',
    header: 'Certificate ID',
    cell: (row) => <RouterLink href={acmPaths.certificate(row.id)}>{row.id}</RouterLink>,
    sortingField: 'id',
    isRowHeader: true,
    width: 420,
  },
  {
    id: 'commonName',
    header: 'Common name',
    cell: (row) => row.commonName,
    sortingField: 'commonName',
    width: 260,
  },
  { id: 'type', header: 'Type', cell: (row) => row.type, sortingField: 'type', width: 160 },
  {
    id: 'status',
    header: 'Status',
    cell: (row) => <CertificateStatusIndicator status={row.certificate.status} />,
    sortingField: 'status',
    width: 210,
  },
  { id: 'inUse', header: 'In use', cell: (row) => row.inUse, sortingField: 'inUse', width: 112 },
  {
    id: 'renewalEligibility',
    header: 'Renewal eligibility',
    cell: (row) => row.renewalEligibility,
    sortingField: 'renewalEligibility',
    width: 140,
  },
  {
    id: 'keyAlgorithm',
    header: 'Key algorithm',
    cell: (row) => row.keyAlgorithm,
    sortingField: 'keyAlgorithm',
    width: 140,
  },
];

function reimportDisabledReason(selected: readonly CertificateSummary[]): string | undefined {
  if (selected.length !== 1) return ONE_CERTIFICATE_REASON;
  return selected[0]?.type === 'IMPORTED' ? undefined : NOT_IMPORTED_REASON;
}

function MoreActions({
  selected,
  onDelete,
}: {
  selected: readonly CertificateSummary[];
  onDelete: () => void;
}) {
  const followLink = useFollowLink();
  const reimportReason = reimportDisabledReason(selected);
  const isDeleteDisabled = selected.length === 0;
  return (
    <ButtonDropdown
      items={[
        {
          id: 'reimport',
          text: 'Reimport certificate',
          disabled: reimportReason !== undefined,
          disabledReason: reimportReason,
          href:
            reimportReason === undefined
              ? acmPaths.reimportCertificate(selected[0]?.id ?? '')
              : undefined,
        },
        {
          id: 'delete',
          text: 'Delete',
          disabled: isDeleteDisabled,
          disabledReason: isDeleteDisabled ? NOTHING_SELECTED_REASON : undefined,
        },
      ]}
      onItemFollow={followLink}
      onItemClick={({ detail }) => {
        if (detail.id === 'delete') onDelete();
      }}
    >
      More actions
    </ButtonDropdown>
  );
}

export function CertificatesPage() {
  const followLink = useFollowLink();
  const { data, error, isPending, isFetching, refetch, dataUpdatedAt } = useCertificates();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [toDelete, setToDelete] = useState<CertificateToDelete[] | null>(null);
  const rows = useMemo(() => (data ?? []).map(toRow), [data]);
  const { items, actions, collectionProps, propertyFilterProps, paginationProps } =
    useEc2Collection(rows, {
      filteringProperties: FILTERING_PROPERTIES,
      filteringPlaceholder: 'Search certificates',
      empty: (
        <EmptyState
          title="No certificates"
          description="You have no certificates in this Region."
          action={
            <Button href={acmPaths.requestCertificate} onFollow={followLink}>
              Request certificate
            </Button>
          }
        />
      ),
      trackBy: 'id',
      pageSize,
    });
  const selected = collectionProps.selectedItems.map(({ certificate }) => certificate);

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="certificates"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={COLUMNS}
        stickyHeader
        resizableColumns
        wrapLines
        selectionType="multi"
        trackBy="id"
        loading={isPending}
        loadingText="Loading certificates"
        empty={
          // "No certificates" would be wrong when the list could not be read
          error && !data ? (
            <EmptyState
              title="Could not load certificates"
              description="The message above says why."
            />
          ) : (
            collectionProps.empty
          )
        }
        enableKeyboardNavigation
        ariaLabels={{
          selectionGroupLabel: 'Certificates selection',
          allItemsSelectionLabel: () => 'Select all certificates',
          itemSelectionLabel: (_selection, row) => `Select ${row.commonName} (${row.id})`,
          tableLabel: TITLE,
        }}
        header={
          <Header
            variant="h1"
            counter={
              data &&
              (selected.length > 0 ? `(${selected.length}/${rows.length})` : `(${rows.length})`)
            }
            actions={
              <SpaceBetween direction="horizontal" size="s" alignItems="center">
                <LastUpdated updatedAt={dataUpdatedAt} />
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh certificates"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <MoreActions
                  selected={selected}
                  onDelete={() =>
                    setToDelete(
                      selected.map(({ id, domainName, isInUse }) => ({ id, domainName, isInUse })),
                    )
                  }
                />
                <Button href={acmPaths.importCertificate} onFollow={followLink}>
                  Import
                </Button>
                <Button variant="primary" href={acmPaths.requestCertificate} onFollow={followLink}>
                  Request
                </Button>
              </SpaceBetween>
            }
          >
            {TITLE}
          </Header>
        }
        filter={<PropertyFilter {...propertyFilterProps} />}
        pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="certificates"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {toDelete && (
        <DeleteCertificatesModal
          certificates={toDelete}
          title="Delete selected certificates?"
          onDismiss={() => setToDelete(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
