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
import type { TableExport } from '../dynamodb-types';
import { formatS3Uri, idFromArn, isTableChildArn } from '../s3-uri';
import { useExport } from './exports-queries';
import { DataMovementStatus, EXPORT_TYPE_LABELS } from './ExportsTable';

const FORMAT_LABELS: Record<string, string> = { DYNAMODB_JSON: 'DynamoDB JSON', ION: 'Amazon Ion' };

function ExportDetails({ item }: { item: TableExport }) {
  return (
    <SpaceBetween size="l">
      <Header variant="h1">{idFromArn(item.arn)}</Header>
      <Container header={<Header variant="h2">Export details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Status', value: <DataMovementStatus status={item.status} /> },
            {
              label: 'Source table',
              value: item.tableName ? (
                <RouterLink href={dynamodbPaths.table(item.tableName)}>{item.tableName}</RouterLink>
              ) : (
                EMPTY_VALUE
              ),
            },
            {
              label: 'Destination S3 bucket',
              value: formatS3Uri(item.s3Bucket, item.s3Prefix),
            },
            {
              label: 'Export type',
              value: item.type ? (EXPORT_TYPE_LABELS[item.type] ?? item.type) : EMPTY_VALUE,
            },
            {
              label: 'Output format',
              value: item.format ? (FORMAT_LABELS[item.format] ?? item.format) : EMPTY_VALUE,
            },
            {
              label: 'Encryption',
              value: item.sseAlgorithm === 'KMS' ? `SSE-KMS (${item.kmsKeyId ?? '-'})` : 'SSE-S3',
            },
            { label: 'Export time', value: formatDateTime(item.exportTime) },
            { label: 'Start time', value: formatDateTime(item.startTime) },
            { label: 'End time', value: formatDateTime(item.endTime) },
            {
              label: 'Item count',
              value: item.itemCount === null ? EMPTY_VALUE : formatCount(item.itemCount),
            },
            {
              label: 'Billed size',
              value: item.billedSizeBytes === null ? EMPTY_VALUE : formatSize(item.billedSizeBytes),
            },
            { label: 'Manifest file', value: item.manifest ?? EMPTY_VALUE },
            ...(item.failureMessage
              ? [{ label: 'Failure message', value: item.failureMessage }]
              : []),
            { label: 'Export ARN', value: <CopyableValue label="Export ARN" value={item.arn} /> },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}

/** Built without a capture. */
export function ExportDetailPage() {
  const { arn = '' } = useParams();
  const isWellFormed = isTableChildArn(arn, 'export');
  const exportQuery = useExport(isWellFormed ? arn : '');

  if (!isWellFormed || (exportQuery.error && isNotFound(exportQuery.error))) {
    return (
      <NotFoundState
        title="Export not found"
        message="The export does not exist in this Region."
        backHref={dynamodbPaths.exports}
        backText="Go to Exports to S3"
      />
    );
  }
  if (exportQuery.error) {
    return (
      <ResourceErrorAlert
        error={exportQuery.error}
        resourceLabel="export"
        onRetry={() => void exportQuery.refetch()}
      />
    );
  }
  if (!exportQuery.data) {
    return <LoadingState text="Loading export" />;
  }
  return <ExportDetails item={exportQuery.data} />;
}
