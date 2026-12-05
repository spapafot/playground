import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { formatSelectionCounter } from '../../../utils/table-text';
import { useDeleteRestStage, useRestStages } from '../apigateway-queries';
import type { RestStage } from '../apigateway-types';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { RestApiLayout } from './RestApiLayout';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<RestStage>[] = [
  { id: 'name', header: 'Stage name', cell: (stage) => stage.name, isRowHeader: true },
  {
    id: 'invokeUrl',
    header: 'Invoke URL',
    cell: (stage) => <CopyableValue label="Invoke URL" value={stage.invokeUrl} />,
  },
  {
    id: 'deploymentId',
    header: 'Deployment ID',
    cell: (stage) => stage.deploymentId ?? EMPTY_VALUE,
  },
  { id: 'created', header: 'Created', cell: (stage) => formatDateTime(stage.createdDate) },
  {
    id: 'lastUpdated',
    header: 'Last updated',
    cell: (stage) => formatDateTime(stage.lastUpdatedDate),
  },
];

interface StagesTableProps {
  apiId: string;
  onDeploy: () => void;
}

function StagesTable({ apiId, onDeploy }: StagesTableProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: stages, error, isPending, isFetching, refetch } = useRestStages(apiId);
  const deleteStage = useDeleteRestStage(apiId);
  const [selectedStages, setSelectedStages] = useState<RestStage[]>([]);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const selectedStage = selectedStages[0];

  function confirmDelete(): void {
    if (!selectedStage) return;
    const stageName = selectedStage.name;
    deleteStage.mutate(stageName, {
      onSuccess: () => {
        notify({ type: 'success', content: `Stage ${stageName} deleted successfully.` });
        setSelectedStages([]);
      },
      onError: (deleteError) => reportError(deleteError, `Failed to delete stage ${stageName}`),
      onSettled: () => setIsDeleteOpen(false),
    });
  }

  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="stages" onRetry={() => void refetch()} />
    );
  }

  return (
    <>
      <Table
        items={stages ?? []}
        columnDefinitions={COLUMN_DEFINITIONS}
        trackBy="name"
        selectionType="single"
        selectedItems={selectedStages}
        onSelectionChange={({ detail }) => setSelectedStages(detail.selectedItems)}
        loading={isPending}
        loadingText="Loading stages"
        resizableColumns
        ariaLabels={{
          selectionGroupLabel: 'Stage selection',
          itemSelectionLabel: (_selection, stage) => `Select ${stage.name}`,
          tableLabel: 'Stages',
        }}
        empty={
          <EmptyState
            title="No stages"
            description="Deploy the API to create a stage."
            action={<Button onClick={onDeploy}>Deploy API</Button>}
          />
        }
        header={
          <Header
            counter={formatSelectionCounter(stages?.length ?? 0, selectedStage !== undefined)}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh stages"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button disabled={!selectedStage} onClick={() => setIsDeleteOpen(true)}>
                  Delete
                </Button>
              </SpaceBetween>
            }
          >
            Stages
          </Header>
        }
      />
      {isDeleteOpen && selectedStage && (
        <ConfirmDeleteModal
          title="Delete stage?"
          loading={deleteStage.isPending}
          onConfirm={confirmDelete}
          onDismiss={() => setIsDeleteOpen(false)}
        >
          Are you sure you want to delete the stage <b>{selectedStage.name}</b>? Its invoke URL
          stops working. You can&apos;t undo this action.
        </ConfirmDeleteModal>
      )}
    </>
  );
}

/** Built without a capture: the stages of a REST API with their invoke URLs. */
export function RestStagesPage() {
  const { apiId = '' } = useParams();

  return (
    <RestApiLayout apiId={apiId}>
      {({ openDeployDialog }) => <StagesTable apiId={apiId} onDeploy={openDeployDialog} />}
    </RestApiLayout>
  );
}
