import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { dialogFailure } from '../../../components/dialog-failure';
import { DialogError } from '../../../components/DialogError';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { formatCount } from '../dynamodb-format';
import { dynamodbPaths } from '../dynamodb-paths';
import type { BulkOperation } from '../dynamodb-types';
import { DataMovementStatus } from '../exports/ExportsTable';
import { formatS3Uri, idFromArn } from '../s3-uri';
import { useBulkOperations, useCancelBulkOperation } from './bulk-operations-queries';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<BulkOperation>[] = [
  {
    id: 'id',
    header: 'Operation ID',
    cell: (operation) => (
      <RouterLink href={dynamodbPaths.bulkOperation(operation.arn)}>
        {idFromArn(operation.arn)}
      </RouterLink>
    ),
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (operation) => <DataMovementStatus status={operation.status} />,
    sortingField: 'status',
  },
  {
    id: 'table',
    header: 'Destination table',
    cell: (operation) => (
      <RouterLink href={dynamodbPaths.table(operation.tableName)}>{operation.tableName}</RouterLink>
    ),
    sortingField: 'tableName',
  },
  {
    id: 'source',
    header: 'Source S3 URL',
    cell: (operation) => formatS3Uri(operation.inputBucket, operation.inputPrefix),
  },
  {
    id: 'processed',
    header: 'Processed items',
    cell: (operation) =>
      operation.processedItemCount === null ? '-' : formatCount(operation.processedItemCount),
  },
  {
    id: 'started',
    header: 'Start time',
    cell: (operation) => formatDateTime(operation.startTime),
    sortingField: 'startTime',
  },
];

function CancelOperationModal({
  operation,
  onDismiss,
}: {
  operation: BulkOperation;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const cancel = useCancelBulkOperation();
  const operationId = idFromArn(operation.arn);

  const error = dialogFailure(cancel.error, `Failed to cancel the bulk operation ${operationId}`);

  function confirm(): void {
    cancel.mutate(operation.arn, {
      onSuccess: () => {
        notify({ type: 'success', content: `Cancelling the bulk operation ${operationId}.` });
        onDismiss();
      },
    });
  }

  return (
    <Modal
      visible
      header="Cancel bulk operation?"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Keep running
            </Button>
            <Button variant="primary" loading={cancel.isPending} onClick={confirm}>
              Cancel operation
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <span>Items already written to {operation.tableName} stay in the table.</span>
        {error && <DialogError error={error} />}
      </SpaceBetween>
    </Modal>
  );
}

/** Built without a capture: bulk put operations, which write S3 items into existing tables. */
export function BulkOperationsPage() {
  const navigate = useNavigate();
  const query = useBulkOperations();
  const [operationToCancel, setOperationToCancel] = useState<BulkOperation | null>(null);
  const openStart = () => navigate(dynamodbPaths.startBulkPut());

  return (
    <>
      <ResourceTable
        title="Bulk operations"
        query={query}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={(operation) => operation.arn}
        getName={(operation) => idFromArn(operation.arn)}
        getSearchTexts={(operation) => [idFromArn(operation.arn), operation.tableName]}
        info={<InfoLink topic="Bulk put items" />}
        description="Write the items of DynamoDB JSON files in S3 into an existing table."
        emptyTitle="No bulk operations"
        emptyDescription="You have not started any bulk put."
        emptyAction={<Button onClick={openStart}>Bulk put items</Button>}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={selected?.status !== 'IN_PROGRESS'}
              onClick={() => selected && setOperationToCancel(selected)}
            >
              Cancel operation
            </Button>
            <Button variant="primary" onClick={openStart}>
              Bulk put items
            </Button>
          </SpaceBetween>
        )}
      />
      {operationToCancel && (
        <CancelOperationModal
          operation={operationToCancel}
          onDismiss={() => setOperationToCancel(null)}
        />
      )}
    </>
  );
}
