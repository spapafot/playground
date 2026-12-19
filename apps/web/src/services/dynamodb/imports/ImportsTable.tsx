import Button from '@cloudscape-design/components/button';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { dynamodbPaths } from '../dynamodb-paths';
import type { TableImport } from '../dynamodb-types';
import { DataMovementStatus } from '../exports/ExportsTable';
import { formatS3Uri, idFromArn } from '../s3-uri';
import { useImports } from './imports-queries';

export const IMPORT_FORMAT_LABELS: Record<string, string> = {
  CSV: 'CSV',
  DYNAMODB_JSON: 'DynamoDB JSON',
  ION: 'Amazon Ion',
};

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<TableImport>[] = [
  {
    id: 'id',
    header: 'Import ID',
    cell: (item) => (
      <RouterLink href={dynamodbPaths.import(item.arn)}>{idFromArn(item.arn)}</RouterLink>
    ),
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (item) => <DataMovementStatus status={item.status} />,
    sortingField: 'status',
  },
  {
    id: 'table',
    header: 'Destination table',
    cell: (item) =>
      item.tableName ? (
        <RouterLink href={dynamodbPaths.table(item.tableName)}>{item.tableName}</RouterLink>
      ) : (
        '-'
      ),
    sortingField: 'tableName',
  },
  {
    id: 'source',
    header: 'Source S3 URL',
    cell: (item) => formatS3Uri(item.s3Bucket, item.s3KeyPrefix),
  },
  {
    id: 'format',
    header: 'Import file format',
    cell: (item) => (item.format ? (IMPORT_FORMAT_LABELS[item.format] ?? item.format) : '-'),
  },
  {
    id: 'started',
    header: 'Start time',
    cell: (item) => formatDateTime(item.startTime),
    sortingField: 'startTime',
  },
];

/** Built without a capture: the imports from S3, each into a new table. */
export function ImportsPage() {
  const navigate = useNavigate();
  const query = useImports();
  const openImport = () => navigate(dynamodbPaths.importTable);

  return (
    <ResourceTable
      title="Imports"
      query={query}
      columnDefinitions={COLUMN_DEFINITIONS}
      getKey={(item) => item.arn}
      getName={(item) => idFromArn(item.arn)}
      getSearchTexts={(item) => [idFromArn(item.arn), item.tableName, item.s3Bucket ?? '']}
      info={<InfoLink topic="Imports from S3" />}
      description="Import CSV, DynamoDB JSON or Amazon Ion files from S3 into a new table."
      emptyTitle="No imports"
      emptyDescription="You have not imported any data from S3."
      emptyAction={<Button onClick={openImport}>Import from S3</Button>}
      renderActions={() => (
        <Button variant="primary" onClick={openImport}>
          Import from S3
        </Button>
      )}
    />
  );
}
