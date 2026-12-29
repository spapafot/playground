import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { CopyableValue } from '../../../components/CopyableValue';
import { DEFAULT_PAGE_SIZE } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { validationStatusDisplay } from '../acm-format';
import type { CertificateDetail, DomainValidation } from '../acm-types';
import { PAGINATION_LABELS } from '../pagination-labels';
import { downloadValidationCsv } from './validation-csv';

const TITLE = 'Domain validation';

function ValidationStatus({ status }: { status: string | null }) {
  if (!status) return EMPTY_VALUE;
  const { type, text } = validationStatusDisplay(status);
  return <StatusIndicator type={type}>{text}</StatusIndicator>;
}

const COLUMNS: TableProps.ColumnDefinition<DomainValidation>[] = [
  {
    id: 'domainName',
    header: 'Domain',
    cell: ({ domainName }) => domainName,
    isRowHeader: true,
    width: 280,
  },
  {
    id: 'validationStatus',
    header: 'Status',
    cell: ({ status }) => <ValidationStatus status={status} />,
    width: 210,
  },
  {
    id: 'renewalStatus',
    header: 'Renewal status',
    cell: ({ renewalStatus }) => <ValidationStatus status={renewalStatus} />,
    width: 210,
  },
  { id: 'dnsType', header: 'Type', cell: ({ record }) => record?.type ?? EMPTY_VALUE, width: 140 },
  {
    id: 'dnsName',
    header: 'CNAME name',
    cell: ({ domainName, record }) =>
      record ? (
        <CopyableValue label={`CNAME name of ${domainName}`} value={record.name} />
      ) : (
        EMPTY_VALUE
      ),
    width: 420,
  },
  {
    id: 'dnsValue',
    header: 'CNAME value',
    cell: ({ domainName, record }) =>
      record ? (
        <CopyableValue label={`CNAME value of ${domainName}`} value={record.value} />
      ) : (
        EMPTY_VALUE
      ),
    width: 420,
  },
];

/** The CNAME records that prove the ownership of each domain name. */
export function DomainValidationTable({ certificate }: { certificate: CertificateDetail }) {
  const { domainValidations } = certificate;
  const { items, collectionProps, paginationProps } = useCollection(domainValidations, {
    pagination: { pageSize: DEFAULT_PAGE_SIZE },
  });
  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={COLUMNS}
      trackBy="domainName"
      resizableColumns
      wrapLines
      ariaLabels={{ tableLabel: TITLE }}
      header={
        <Header
          counter={`(${domainValidations.length})`}
          actions={
            <Button
              iconName="download"
              iconAlign="right"
              disabled={domainValidations.every(({ record }) => record === null)}
              onClick={() => downloadValidationCsv(certificate.id, domainValidations)}
            >
              Export to CSV
            </Button>
          }
        >
          {TITLE}
        </Header>
      }
      pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
    />
  );
}
