import type { PropertyFilterQuery } from '@cloudscape-design/collection-hooks';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import PropertyFilter from '@cloudscape-design/components/property-filter';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { EmptyState } from '../../../components/EmptyState';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useFormFlash } from '../../../shell/use-form-flash';
import { useEc2Collection } from '../../ec2/components/use-ec2-collection';
import { route53Paths } from '../../route53/route53-paths';
import { validationStatusDisplay } from '../acm-format';
import { acmPaths } from '../acm-paths';
import { useCertificate, useCertificateDomains, useCreateDnsRecords } from '../acm-queries';
import type { CertificateDetail, CertificateDomain } from '../acm-types';
import { CertificateNotFound } from '../CertificateNotFound';
import { PAGINATION_LABELS } from '../pagination-labels';
import { ValidationStatus } from '../ValidationStatus';
import { UnaskedZonesAlert } from './UnaskedZonesAlert';

const TITLE = 'Create DNS records in Amazon Route 53';
const YES = 'Yes';
const NO = 'No';
const WAITING_STATUSES = ['PENDING_VALIDATION', 'FAILED'];

/** A domain with its columns as text, so that the filter sees what is shown. */
interface DomainRow {
  domainName: string;
  status: string | null;
  statusText: string;
  isInRoute53: string;
  /** Null when the domain can be selected. */
  disabledReason: string | null;
}

const FILTERING_PROPERTIES = [
  { key: 'domainName', propertyLabel: 'Domain', groupValuesLabel: 'Domains' },
  {
    key: 'statusText',
    propertyLabel: 'Validation status',
    groupValuesLabel: 'Validation statuses',
  },
  {
    key: 'isInRoute53',
    propertyLabel: 'Is domain in Route 53?',
    groupValuesLabel: 'Is domain in Route 53? values',
  },
];

/** The console's own filter: what still waits for a record that Route 53 can take. */
const DEFAULT_QUERY: PropertyFilterQuery = {
  tokens: [],
  operation: 'and',
  tokenGroups: [
    {
      operation: 'or',
      tokens: WAITING_STATUSES.map((status) => ({
        propertyKey: 'statusText',
        operator: '=',
        value: validationStatusDisplay(status).text,
      })),
    },
    { propertyKey: 'isInRoute53', operator: '=', value: YES },
  ],
};

const COLUMNS: TableProps.ColumnDefinition<DomainRow>[] = [
  {
    id: 'domainName',
    header: 'Domain',
    cell: ({ domainName }) => domainName,
    isRowHeader: true,
    width: 280,
  },
  {
    id: 'validationStatus',
    header: 'Validation status',
    cell: ({ status }) => <ValidationStatus status={status} />,
    width: 210,
  },
  {
    id: 'isInRoute53',
    header: 'Is domain in Route 53?',
    cell: ({ isInRoute53 }) => isInRoute53,
    width: 420,
  },
];

function toRows(certificate: CertificateDetail, domains: readonly CertificateDomain[]) {
  return certificate.domainValidations.map(({ domainName, status, record }): DomainRow => {
    const domain = domains.find((entry) => entry.domainName === domainName);
    const isInRoute53 = (domain?.hostedZones.length ?? 0) > 0;
    let disabledReason: string | null = null;
    if (!isInRoute53) {
      disabledReason = domain?.unaskedZones.length
        ? 'An NS record sends this domain to name servers outside of Route 53.'
        : 'Route 53 has no public hosted zone for this domain.';
    } else if (!record) disabledReason = 'ACM has made no record for this domain yet.';
    return {
      domainName,
      status,
      statusText: status ? validationStatusDisplay(status).text : EMPTY_VALUE,
      isInRoute53: isInRoute53 ? YES : NO,
      disabledReason,
    };
  });
}

function FailedRequestAlert({ hasEveryZone }: { hasEveryZone: boolean }) {
  return (
    <Alert type="warning" header="Records don't change a failed request">
      ACM doesn&apos;t look at the domains of this certificate again.{' '}
      {hasEveryZone
        ? 'Request a new certificate now that the hosted zone is there.'
        : 'Request a new certificate once every domain has a hosted zone.'}
    </Alert>
  );
}

function NoHostedZoneAlert() {
  return (
    <Alert type="info" header="No domain of this certificate is in Route 53">
      A record needs a public hosted zone for its domain.{' '}
      <RouterLink href={route53Paths.createHostedZone}>Create hosted zone</RouterLink>
    </Alert>
  );
}

/** What the button writes: the selection holds on to rows that the filter hides. */
function selectionText(selectedCount: number, hiddenCount: number): string {
  const selectedText = `${selectedCount} ${selectedCount === 1 ? 'domain' : 'domains'} selected`;
  if (hiddenCount === 0) return selectedText;
  return `${selectedText}. The filter hides ${hiddenCount} of them.`;
}

function CreateDnsRecordsForm({
  certificate,
  domains,
}: {
  certificate: CertificateDetail;
  domains: readonly CertificateDomain[];
}) {
  const navigate = useNavigate();
  const flash = useFormFlash('acm-create-dns-records-page');
  const createRecords = useCreateDnsRecords(certificate.id);
  const rows = useMemo(() => toRows(certificate, domains), [certificate, domains]);
  const collection = useEc2Collection(rows, {
    filteringProperties: FILTERING_PROPERTIES,
    filteringPlaceholder: 'Search domains',
    defaultQuery: DEFAULT_QUERY,
    defaultSelectedItems: rows.filter(
      ({ status, disabledReason }) =>
        disabledReason === null && WAITING_STATUSES.includes(status ?? ''),
    ),
    empty: (
      <EmptyState
        title="No domains"
        description="Only a requested certificate has domains to validate."
      />
    ),
    trackBy: 'domainName',
  });
  const { items, allPageItems, collectionProps, propertyFilterProps, paginationProps } = collection;
  const selected = collectionProps.selectedItems;
  const hiddenCount = selected.filter((row) => !allPageItems.includes(row)).length;
  const hasUnaskedZones = domains.some(({ unaskedZones }) => unaskedZones.length > 0);
  const isEveryInRoute53 = rows.every(({ isInRoute53 }) => isInRoute53 === YES);
  const isNoneInRoute53 = rows.every(({ isInRoute53 }) => isInRoute53 === NO);

  function submit(): void {
    createRecords.mutate(
      selected.map(({ domainName }) => domainName),
      {
        onSuccess: () => {
          flash.reportSuccess(
            `Successfully created DNS records in Amazon Route 53 for certificate with ID ${certificate.id}.`,
          );
          navigate(acmPaths.certificate(certificate.id));
        },
        onError: (error) => flash.reportFailure(error, 'Failed to create the DNS records'),
      },
    );
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Form
        actions={
          <SpaceBetween direction="horizontal" size="m" alignItems="center">
            <Box color="text-body-secondary">{selectionText(selected.length, hiddenCount)}</Box>
            <FormActions
              submitLabel="Create records"
              isSubmitting={createRecords.isPending}
              isSubmitDisabled={selected.length === 0}
              onCancel={() => navigate(acmPaths.certificate(certificate.id))}
            />
          </SpaceBetween>
        }
      >
        <SpaceBetween size="l">
          {certificate.status === 'FAILED' && (
            <FailedRequestAlert hasEveryZone={isEveryInRoute53} />
          )}
          {isNoneInRoute53 && !hasUnaskedZones && <NoHostedZoneAlert />}
          {hasUnaskedZones && <UnaskedZonesAlert domains={domains} />}
          <Table
            {...collectionProps}
            items={items}
            columnDefinitions={COLUMNS}
            selectionType="multi"
            trackBy="domainName"
            isItemDisabled={({ disabledReason }) => disabledReason !== null}
            resizableColumns
            wrapLines
            enableKeyboardNavigation
            ariaLabels={{
              tableLabel: TITLE,
              selectionGroupLabel: 'Domains selection',
              allItemsSelectionLabel: () => 'Select all domains',
              itemSelectionLabel: (_selection, { domainName, disabledReason }) =>
                [`Select ${domainName}`, disabledReason].filter(Boolean).join('. '),
            }}
            header={
              <Header variant="h1" counter={`(${selected.length}/${rows.length})`}>
                {TITLE}
              </Header>
            }
            filter={<PropertyFilter {...propertyFilterProps} enableTokenGroups />}
            pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
          />
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function CreateDnsRecordsPage() {
  const { certificateId = '' } = useParams();
  const certificate = useCertificate(certificateId);
  const domains = useCertificateDomains(certificateId);
  const error = certificate.error ?? domains.error;

  if (isNotFound(error)) return <CertificateNotFound certificateId={certificateId} />;
  if (certificate.data && domains.data) {
    return <CreateDnsRecordsForm certificate={certificate.data} domains={domains.data} />;
  }
  return (
    <SpaceBetween size="l">
      <Header variant="h1">{TITLE}</Header>
      {error ? (
        <ResourceErrorAlert
          error={error}
          resourceLabel="domains of the certificate"
          onRetry={() => {
            void certificate.refetch();
            void domains.refetch();
          }}
        />
      ) : (
        <LoadingState text="Loading domains" />
      )}
    </SpaceBetween>
  );
}
