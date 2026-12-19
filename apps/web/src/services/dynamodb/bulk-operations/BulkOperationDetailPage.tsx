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
import type { BulkOperation } from '../dynamodb-types';
import { DataMovementStatus } from '../exports/ExportsTable';
import { formatS3Uri, idFromArn } from '../s3-uri';
import { useBulkOperation } from './bulk-operations-queries';

const OUTPUT_TYPE_LABELS: Record<string, string> = {
  ERROR: 'Errors',
  CONDITION_CHECK_FAILURE: 'Condition check failures',
};

function formatOptional(value: number | null, format: (value: number) => string): string {
  return value === null ? EMPTY_VALUE : format(value);
}

function OperationDetails({ operation }: { operation: BulkOperation }) {
  return (
    <SpaceBetween size="l">
      <Header variant="h1">{idFromArn(operation.arn)}</Header>
      <Container header={<Header variant="h2">Operation details</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            { label: 'Status', value: <DataMovementStatus status={operation.status} /> },
            {
              label: 'Destination table',
              value: (
                <RouterLink href={dynamodbPaths.table(operation.tableName)}>
                  {operation.tableName}
                </RouterLink>
              ),
            },
            {
              label: 'Source S3 URL',
              value: formatS3Uri(operation.inputBucket, operation.inputPrefix),
            },
            {
              label: 'Report S3 URL',
              value: formatS3Uri(operation.outputBucket, operation.outputPrefix),
            },
            {
              label: 'Reported records',
              value:
                operation.outputTypes.map((type) => OUTPUT_TYPE_LABELS[type] ?? type).join(', ') ||
                EMPTY_VALUE,
            },
            {
              label: 'Performance tier',
              value: operation.performanceTier === 'ACCELERATED' ? 'Accelerated' : 'Standard',
            },
            {
              label: 'Maximum write request units',
              value: formatOptional(operation.maxWriteRequestUnits, formatCount),
            },
            { label: 'Start time', value: formatDateTime(operation.startTime) },
            { label: 'End time', value: formatDateTime(operation.endTime) },
            {
              label: 'Processed items',
              value: formatOptional(operation.processedItemCount, formatCount),
            },
            {
              label: 'Failed items',
              value: formatOptional(operation.failedItemCount, formatCount),
            },
            {
              label: 'Processed input',
              value: formatOptional(operation.processedInputBytes, formatSize),
            },
            ...(operation.failureMessage
              ? [{ label: 'Failure message', value: operation.failureMessage }]
              : []),
            {
              label: 'Operation ARN',
              value: <CopyableValue label="Operation ARN" value={operation.arn} />,
            },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}

/** Built without a capture. */
export function BulkOperationDetailPage() {
  const { arn = '' } = useParams();
  const operation = useBulkOperation(arn);

  if (operation.error && isNotFound(operation.error)) {
    return (
      <NotFoundState
        title="Bulk operation not found"
        message="The bulk operation does not exist in this Region."
        backHref={dynamodbPaths.bulkOperations}
        backText="Go to Bulk put items"
      />
    );
  }
  if (operation.error) {
    return (
      <ResourceErrorAlert
        error={operation.error}
        resourceLabel="bulk operation"
        onRetry={() => void operation.refetch()}
      />
    );
  }
  if (!operation.data) {
    return <LoadingState text="Loading bulk operation" />;
  }
  return <OperationDetails operation={operation.data} />;
}
