import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { formatDateTime } from '../../../../utils/format';
import { ResourceStateIndicator } from '../../components/ResourceStateIndicator';
import { formatOperationType } from '../instances-format';
import { useInstanceOperations } from '../instances-queries';

/** History (built without a capture): the instance's operations from GetOperationsForResource. */
export function HistoryTab({ instanceName }: { instanceName: string }) {
  const operations = useInstanceOperations(instanceName);

  return (
    <SpaceBetween size="m">
      {operations.error && (
        <ResourceErrorAlert
          error={operations.error}
          resourceLabel="the history"
          onRetry={() => void operations.refetch()}
        />
      )}
      <Table
        items={operations.data ?? []}
        loading={operations.isPending}
        loadingText="Loading history"
        trackBy="id"
        header={
          <Header
            variant="h2"
            counter={operations.data ? `(${operations.data.length})` : undefined}
            description="The changes made to this instance, newest first."
            actions={
              <Button
                iconName="refresh"
                ariaLabel="Refresh history"
                loading={operations.isFetching && !operations.isPending}
                onClick={() => void operations.refetch()}
              />
            }
          >
            History
          </Header>
        }
        columnDefinitions={[
          {
            id: 'operation',
            header: 'Operation',
            cell: (operation) => formatOperationType(operation.operationType),
            isRowHeader: true,
          },
          {
            id: 'status',
            header: 'Status',
            cell: (operation) => (
              <SpaceBetween size="xxs">
                <ResourceStateIndicator state={operation.status} />
                {operation.errorDetails && (
                  <Box variant="small" color="text-status-error">
                    {operation.errorDetails}
                  </Box>
                )}
              </SpaceBetween>
            ),
          },
          { id: 'time', header: 'Time', cell: (operation) => formatDateTime(operation.createdAt) },
        ]}
        empty={<EmptyState title="No history" description="No operations to display." />}
      />
    </SpaceBetween>
  );
}
