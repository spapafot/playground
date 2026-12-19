import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { ConfirmDeleteModal } from '../rest-api/ConfirmDeleteModal';
import { ConfirmActionModal } from './ConfirmActionModal';
import {
  useChangeStageDeployment,
  useDeleteDeployment,
  useRestDeployments,
} from './rest-stages-queries';
import type { RestDeployment, RestStageDetail } from './rest-stages-types';

type OpenModal = { kind: 'activate' | 'delete'; deployment: RestDeployment } | null;

function deploymentStatus(deployment: RestDeployment, stage: RestStageDetail): string {
  if (deployment.id === stage.deploymentId) return 'Active';
  if (deployment.id === stage.canary?.deploymentId) return 'Canary';
  return EMPTY_VALUE;
}

function describeDeployment(deployment: RestDeployment): string {
  return deployment.description
    ? `${deployment.id} (${deployment.description})`
    : `${deployment.id} (${formatDateTime(deployment.createdDate)})`;
}

/** Built without a capture: the API's deployments, with rollback for this stage. */
export function DeploymentHistoryTab({ apiId, stage }: { apiId: string; stage: RestStageDetail }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const { data: deployments, error, isPending, isFetching, refetch } = useRestDeployments(apiId);
  const changeDeployment = useChangeStageDeployment(apiId, stage.name);
  const deleteDeployment = useDeleteDeployment(apiId);
  const [selected, setSelected] = useState<RestDeployment[]>([]);
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  // Held by ID so a refreshed list keeps the selection
  const selectedDeployment = deployments?.find((deployment) => deployment.id === selected[0]?.id);

  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="deployments"
        onRetry={() => void refetch()}
      />
    );
  }

  function activate(deployment: RestDeployment): void {
    changeDeployment.mutate(deployment.id, {
      onSuccess: () =>
        notify({
          type: 'success',
          content: `Stage ${stage.name} now serves deployment ${deployment.id}.`,
        }),
      onError: (activateError) =>
        reportError(activateError, `Failed to change the active deployment of ${stage.name}`),
      onSettled: () => setOpenModal(null),
    });
  }

  function remove(deployment: RestDeployment): void {
    deleteDeployment.mutate(deployment.id, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully deleted deployment ${deployment.id}.` });
        setSelected([]);
      },
      onError: (deleteError) =>
        reportError(deleteError, `Failed to delete deployment ${deployment.id}`),
      onSettled: () => setOpenModal(null),
    });
  }

  const columns: TableProps.ColumnDefinition<RestDeployment>[] = [
    {
      id: 'date',
      header: 'Deployment date',
      cell: (deployment) => formatDateTime(deployment.createdDate),
      isRowHeader: true,
    },
    { id: 'status', header: 'Status', cell: (deployment) => deploymentStatus(deployment, stage) },
    {
      id: 'description',
      header: 'Description',
      cell: (deployment) => deployment.description ?? EMPTY_VALUE,
    },
    { id: 'id', header: 'Deployment ID', cell: (deployment) => deployment.id },
    {
      id: 'stages',
      header: 'Stages',
      cell: (deployment) => deployment.stages.join(', ') || EMPTY_VALUE,
    },
  ];
  const isActive = selectedDeployment?.id === stage.deploymentId;
  const isServing = (selectedDeployment?.stages.length ?? 0) > 0;

  return (
    <>
      <Table
        items={deployments ?? []}
        columnDefinitions={columns}
        trackBy="id"
        variant="container"
        selectionType="single"
        selectedItems={selectedDeployment ? [selectedDeployment] : []}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        loading={isPending}
        loadingText="Loading deployments"
        ariaLabels={{
          selectionGroupLabel: 'Deployment selection',
          itemSelectionLabel: (_selection, deployment) => `Select ${deployment.id}`,
          tableLabel: 'Deployment history',
        }}
        empty={<EmptyState title="No deployments" description="Deploy the API to create one." />}
        header={
          <Header
            counter={`(${deployments?.length ?? 0})`}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh deployments"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  ariaLabel="Delete deployment"
                  disabled={!selectedDeployment || isServing}
                  disabledReason={
                    isServing ? 'A stage serves this deployment. Move the stage first.' : undefined
                  }
                  onClick={() =>
                    selectedDeployment &&
                    setOpenModal({ kind: 'delete', deployment: selectedDeployment })
                  }
                >
                  Delete
                </Button>
                <Button
                  disabled={!selectedDeployment || isActive}
                  disabledReason={
                    isActive ? 'The stage serves this deployment already.' : undefined
                  }
                  onClick={() =>
                    selectedDeployment &&
                    setOpenModal({ kind: 'activate', deployment: selectedDeployment })
                  }
                >
                  Change active deployment
                </Button>
              </SpaceBetween>
            }
          >
            Deployment history
          </Header>
        }
      />
      {openModal?.kind === 'activate' && (
        <ConfirmActionModal
          title="Change active deployment"
          confirmLabel="Change active deployment"
          loading={changeDeployment.isPending}
          onConfirm={() => activate(openModal.deployment)}
          onDismiss={() => setOpenModal(null)}
        >
          Stage <b>{stage.name}</b> will serve deployment{' '}
          <b>{describeDeployment(openModal.deployment)}</b>. Its invoke URL answers with that
          deployment at once.
        </ConfirmActionModal>
      )}
      {openModal?.kind === 'delete' && (
        <ConfirmDeleteModal
          title="Delete deployment"
          loading={deleteDeployment.isPending}
          onConfirm={() => remove(openModal.deployment)}
          onDismiss={() => setOpenModal(null)}
        >
          Are you sure you want to delete the deployment{' '}
          <b>{describeDeployment(openModal.deployment)}</b>? You can&apos;t roll a stage back to it
          afterwards.
        </ConfirmDeleteModal>
      )}
    </>
  );
}
