import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { formatCount, formatSize } from '../dynamodb-format';
import { dynamodbPaths } from '../dynamodb-paths';
import type { TableImport } from '../dynamodb-types';
import { DataMovementStatus } from '../exports/ExportsTable';
import { formatS3Uri, idFromArn, isTableChildArn } from '../s3-uri';
import { useImport } from './imports-queries';
import { IMPORT_FORMAT_LABELS } from './ImportsTable';

const COMPRESSION_LABELS: Record<string, string> = {
  NONE: 'No compression',
  GZIP: 'GZIP',
  ZSTD: 'ZSTD',
};

function formatOptionalCount(count: number | null): string {
  return count === null ? EMPTY_VALUE : formatCount(count);
}

function ImportDetails({ item }: { item: TableImport }) {
  return (
    <SpaceBetween size="l">
      <Header variant="h1">{idFromArn(item.arn)}</Header>
      <Container header={<Header variant="h2">Import details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Status', value: <DataMovementStatus status={item.status} /> },
            {
              label: 'Destination table',
              value: item.tableName ? (
                <RouterLink href={dynamodbPaths.table(item.tableName)}>{item.tableName}</RouterLink>
              ) : (
                EMPTY_VALUE
              ),
            },
            { label: 'Source S3 URL', value: formatS3Uri(item.s3Bucket, item.s3KeyPrefix) },
            {
              label: 'Import file format',
              value: item.format ? (IMPORT_FORMAT_LABELS[item.format] ?? item.format) : EMPTY_VALUE,
            },
            {
              label: 'Import file compression',
              value: item.compression
                ? (COMPRESSION_LABELS[item.compression] ?? item.compression)
                : EMPTY_VALUE,
            },
            { label: 'Start time', value: formatDateTime(item.startTime) },
            { label: 'End time', value: formatDateTime(item.endTime) },
            { label: 'Processed items', value: formatOptionalCount(item.processedItemCount) },
            { label: 'Imported items', value: formatOptionalCount(item.importedItemCount) },
            {
              label: 'Processed size',
              value:
                item.processedSizeBytes === null
                  ? EMPTY_VALUE
                  : formatSize(item.processedSizeBytes),
            },
            { label: 'Errors', value: formatOptionalCount(item.errorCount) },
            ...(item.failureMessage
              ? [{ label: 'Failure message', value: item.failureMessage }]
              : []),
            { label: 'Import ARN', value: <CopyableValue label="Import ARN" value={item.arn} /> },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}

/** Built without a capture. */
export function ImportDetailPage() {
  const { arn = '' } = useParams();
  const isWellFormed = isTableChildArn(arn, 'import');
  const importQuery = useImport(isWellFormed ? arn : '');

  if (!isWellFormed || (importQuery.error && isNotFound(importQuery.error))) {
    return (
      <NotFoundState
        title="Import not found"
        message="The import does not exist in this Region."
        backHref={dynamodbPaths.imports}
        backText="Go to Imports from S3"
      />
    );
  }
  if (importQuery.error) {
    return (
      <ResourceErrorAlert
        error={importQuery.error}
        resourceLabel="import"
        onRetry={() => void importQuery.refetch()}
      />
    );
  }
  if (!importQuery.data) {
    return <LoadingState text="Loading import" />;
  }
  return <ImportDetails item={importQuery.data} />;
}
