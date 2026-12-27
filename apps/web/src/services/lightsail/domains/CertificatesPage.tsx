import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useCollection } from '@cloudscape-design/collection-hooks';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ResourceStateIndicator } from '../components/ResourceStateIndicator';
import { formatState } from '../lightsail-format';
import { lightsailPaths } from '../lightsail-paths';
import { useCertificates, useRegion } from '../lightsail-queries';
import type { CertificateSummary } from '../lightsail-types';
import { formatAttachedResources } from './domains-format';
import { useDeleteCertificate } from './domains-queries';

const TITLE = 'SSL/TLS certificates';
const IN_USE_REASON =
  "You can't delete a certificate while it's in use by a resource. Detach it from the resource first.";

// A domain's validation is SUCCESS, PENDING_VALIDATION or FAILED
function validationStatusType(status: string | null): StatusIndicatorProps.Type {
  if (status === 'SUCCESS') return 'success';
  if (status === 'FAILED') return 'error';
  return 'in-progress';
}

type OpenModal = { kind: 'records' | 'delete'; certificate: CertificateSummary } | null;

function ValidationRecordsModal({
  certificate,
  onDismiss,
}: {
  certificate: CertificateSummary;
  onDismiss: () => void;
}) {
  return (
    <Modal
      visible
      size="large"
      header={`Validation records of ${certificate.name}`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Close
          </Button>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          Lightsail validates each domain of a certificate through a CNAME record in the DNS of the
          domain. The emulator answers no record to add. It issues a certificate within a second
          when your DNS zones cover all of its domains, and fails it otherwise.
        </Box>
        <Table
          variant="embedded"
          items={certificate.domainValidationRecords}
          trackBy={(record) => record.domainName ?? ''}
          ariaLabels={{ tableLabel: 'Validation records' }}
          columnDefinitions={[
            { id: 'domain', header: 'Domain', cell: (record) => record.domainName ?? EMPTY_VALUE },
            {
              id: 'name',
              header: 'Record name',
              cell: (record) => record.recordName ?? EMPTY_VALUE,
            },
            {
              id: 'type',
              header: 'Record type',
              cell: (record) => record.recordType ?? EMPTY_VALUE,
            },
            { id: 'value', header: 'Value', cell: (record) => record.recordValue ?? EMPTY_VALUE },
            {
              id: 'status',
              header: 'Status',
              cell: (record) => (
                <StatusIndicator type={validationStatusType(record.validationStatus)}>
                  {formatState(record.validationStatus)}
                </StatusIndicator>
              ),
            },
          ]}
          empty="No validation records"
        />
      </SpaceBetween>
    </Modal>
  );
}

function DeleteCertificateModal({
  certificate,
  onDismiss,
}: {
  certificate: CertificateSummary;
  onDismiss: () => void;
}) {
  const deleteCertificate = useDeleteCertificate();
  const { notify } = useNotifications();
  const reportError = useReportError();

  function confirm(): void {
    deleteCertificate.mutate(certificate.name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Deleted the certificate ${certificate.name}.` });
        onDismiss();
      },
      onError: (error) => {
        reportError(error, `Failed to delete ${certificate.name}`);
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header={`Delete ${certificate.name}?`}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button variant="primary" loading={deleteCertificate.isPending} onClick={confirm}>
                Delete
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      Deleting the certificate <strong>{certificate.name}</strong> is permanent and cannot be
      undone.
    </Modal>
  );
}

/**
 * SSL/TLS certificates, as captured: the header with its count, the load balancer note and the
 * table with "Find certificates". The Actions column (built without a capture) shows the
 * validation records and deletes a certificate that no resource uses.
 */
export function CertificatesPage() {
  const certificates = useCertificates();
  const region = useRegion();
  const followLink = useFollowLink();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const regionText = region.data ? `${region.data.displayName} (${region.data.name})` : EMPTY_VALUE;

  const createButton = (
    <Button href={lightsailPaths.createCertificate} onFollow={followLink}>
      Create certificate
    </Button>
  );

  const columnDefinitions: TableProps.ColumnDefinition<CertificateSummary>[] = [
    {
      id: 'name',
      header: 'Name',
      isRowHeader: true,
      sortingField: 'name',
      cell: (certificate) => (
        <SpaceBetween size="xxxs">
          <span>{certificate.name}</span>
          <Box variant="small" color="text-body-secondary">
            {certificate.domainName ?? EMPTY_VALUE}
          </Box>
        </SpaceBetween>
      ),
    },
    {
      id: 'region',
      header: 'AWS Region',
      // One Region: every row sorts the same, as the column stays sortable in the console
      sortingComparator: () => 0,
      cell: () => regionText,
    },
    {
      id: 'status',
      header: 'Status',
      sortingField: 'status',
      cell: (certificate) => <ResourceStateIndicator state={certificate.status} />,
    },
    {
      id: 'attached',
      header: 'Attached resource',
      cell: (certificate) => formatAttachedResources(certificate.inUseResourceCount),
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: (certificate) => (
        <ButtonDropdown
          variant="inline-icon"
          ariaLabel={`Actions for ${certificate.name}`}
          expandToViewport
          items={[
            { id: 'records', text: 'View validation records' },
            {
              id: 'delete',
              text: 'Delete',
              disabled: certificate.inUseResourceCount > 0,
              disabledReason: IN_USE_REASON,
            },
          ]}
          onItemClick={({ detail }) =>
            setOpenModal({ kind: detail.id === 'delete' ? 'delete' : 'records', certificate })
          }
        />
      ),
    },
  ];

  const { items, collectionProps, filterProps, filteredItemsCount } = useCollection(
    certificates.data ?? [],
    {
      filtering: {
        filteringFunction: (certificate, text) => {
          const needle = text.trim().toLowerCase();
          return [
            certificate.name,
            certificate.domainName ?? '',
            ...certificate.subjectAlternativeNames,
            formatState(certificate.status),
          ].some((value) => value.toLowerCase().includes(needle));
        },
        empty: (
          <EmptyState
            title="No certificates"
            description="Create a certificate to get started."
            action={createButton}
          />
        ),
        noMatch: <EmptyState title="No matches" description="No certificate matches the search." />,
      },
      sorting: { defaultState: { sortingColumn: { sortingField: 'name' } } },
    },
  );

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          counter={certificates.data ? `(${certificates.data.length})` : undefined}
          info={<InfoLink topic={TITLE} />}
          description="TLS certificates allow encrypted web traffic (HTTPS) connections to Lightsail resources. They also allow for the use of a registered domain with your resources. You can't delete certificates while they're in use by a resource"
          actions={
            <Button variant="primary" href={lightsailPaths.createCertificate} onFollow={followLink}>
              Create certificate
            </Button>
          }
        >
          {TITLE}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Alert type="info">
          Load balancer TLS certificates are not shown in this list. Certificates for load balancers
          can be managed from the load balancer that they&apos;re attached to.
        </Alert>
        {certificates.error ? (
          <ResourceErrorAlert
            error={certificates.error}
            resourceLabel="certificates"
            onRetry={() => void certificates.refetch()}
          />
        ) : (
          <Table
            {...collectionProps}
            items={items}
            trackBy="name"
            loading={certificates.isPending}
            loadingText="Loading certificates"
            ariaLabels={{ tableLabel: 'Certificates' }}
            columnDefinitions={columnDefinitions}
            filter={
              <TextFilter
                {...filterProps}
                filteringPlaceholder="Find certificates"
                filteringAriaLabel="Find certificates"
                countText={
                  filterProps.filteringText
                    ? `${filteredItemsCount ?? 0} ${filteredItemsCount === 1 ? 'match' : 'matches'}`
                    : undefined
                }
              />
            }
          />
        )}
      </SpaceBetween>
      {openModal?.kind === 'records' && (
        <ValidationRecordsModal
          certificate={openModal.certificate}
          onDismiss={() => setOpenModal(null)}
        />
      )}
      {openModal?.kind === 'delete' && (
        <DeleteCertificateModal
          certificate={openModal.certificate}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </ContentLayout>
  );
}
