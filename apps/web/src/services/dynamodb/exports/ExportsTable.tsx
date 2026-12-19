import Button from '@cloudscape-design/components/button';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { dynamodbPaths } from '../dynamodb-paths';
import type { TableExport } from '../dynamodb-types';
import { formatS3Uri, idFromArn } from '../s3-uri';
import { useExports } from './exports-queries';

export function DataMovementStatus({ status }: { status: string }) {
  switch (status) {
    case 'COMPLETED':
      return <StatusIndicator type="success">Completed</StatusIndicator>;
    case 'IN_PROGRESS':
      return <StatusIndicator type="in-progress">In progress</StatusIndicator>;
    case 'FAILED':
      return <StatusIndicator type="error">Failed</StatusIndicator>;
    case 'CANCELLING':
      return <StatusIndicator type="in-progress">Cancelling</StatusIndicator>;
    case 'CANCELLED':
      return <StatusIndicator type="stopped">Cancelled</StatusIndicator>;
    default:
      return <StatusIndicator type="info">{status}</StatusIndicator>;
  }
}

export const EXPORT_TYPE_LABELS: Record<string, string> = {
  FULL_EXPORT: 'Full export',
  INCREMENTAL_EXPORT: 'Incremental export',
};

function columnDefinitions(showTable: boolean): TableProps.ColumnDefinition<TableExport>[] {
  return [
    {
      id: 'id',
      header: 'Export ID',
      cell: (item) => (
        <RouterLink href={dynamodbPaths.export(item.arn)}>{idFromArn(item.arn)}</RouterLink>
      ),
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (item) => <DataMovementStatus status={item.status} />,
      sortingField: 'status',
    },
    ...(showTable
      ? [
          {
            id: 'table',
            header: 'Source table',
            cell: (item: TableExport) =>
              item.tableName ? (
                <RouterLink href={dynamodbPaths.table(item.tableName)}>{item.tableName}</RouterLink>
              ) : (
                '-'
              ),
            sortingField: 'tableName',
          },
        ]
      : []),
    {
      id: 'destination',
      header: 'Destination S3 bucket',
      cell: (item) => formatS3Uri(item.s3Bucket, item.s3Prefix),
    },
    {
      id: 'type',
      header: 'Export type',
      cell: (item) => (item.type ? (EXPORT_TYPE_LABELS[item.type] ?? item.type) : '-'),
    },
    {
      id: 'started',
      header: 'Export job start time',
      cell: (item) => formatDateTime(item.startTime),
      sortingField: 'startTime',
    },
  ];
}

interface ExportsTableProps {
  /** Only this table's exports, on the table's Exports and streams tab. */
  tableName?: string;
  variant: 'full-page' | 'container';
}

/** Built without a capture: the export jobs, newest first as DynamoDB lists them. */
export function ExportsTable({ tableName, variant }: ExportsTableProps) {
  const navigate = useNavigate();
  const exportsQuery = useExports();
  const query = {
    ...exportsQuery,
    data: tableName
      ? exportsQuery.data?.filter((item) => item.tableName === tableName)
      : exportsQuery.data,
  };
  const openExport = () => navigate(dynamodbPaths.exportTable(tableName));

  return (
    <ResourceTable
      title="Exports"
      variant={variant}
      query={query}
      columnDefinitions={columnDefinitions(tableName === undefined)}
      getKey={(item) => item.arn}
      getName={(item) => idFromArn(item.arn)}
      getSearchTexts={(item) => [idFromArn(item.arn), item.tableName, item.s3Bucket ?? '']}
      info={<InfoLink topic="Exports to S3" />}
      description="Export a copy of a table's data to an S3 bucket. The table needs point-in-time recovery."
      emptyTitle="No exports"
      emptyDescription={
        tableName ? 'This table has not been exported.' : 'You have not exported any table.'
      }
      emptyAction={<Button onClick={openExport}>Export to S3</Button>}
      renderActions={() => (
        <Button variant={variant === 'full-page' ? 'primary' : 'normal'} onClick={openExport}>
          Export to S3
        </Button>
      )}
    />
  );
}
