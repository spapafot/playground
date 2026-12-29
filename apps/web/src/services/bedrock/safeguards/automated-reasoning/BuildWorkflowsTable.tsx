import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { UseQueryResult } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatDateTime } from '../../../../utils/format';
import { buildStatus, buildTypeLabel, canCancelBuild, isBuildRunning } from '../safeguards-format';
import { safeguardsPaths } from '../safeguards-paths';
import { useCancelBuildWorkflow } from '../safeguards-queries';
import type { BuildWorkflow } from '../safeguards-types';
import { DeleteBuildModal } from './DeleteBuildModal';
import { StartBuildModal } from './StartBuildModal';

function columnsOf(policyId: string): TableProps.ColumnDefinition<BuildWorkflow>[] {
  return [
    {
      id: 'id',
      header: 'Build workflow ID',
      cell: (workflow) => (
        <RouterLink href={safeguardsPaths.policyBuild(policyId, workflow.id)}>
          {workflow.id}
        </RouterLink>
      ),
      isRowHeader: true,
    },
    { id: 'type', header: 'Type', cell: (workflow) => buildTypeLabel(workflow.type) },
    {
      id: 'document',
      header: 'Document',
      cell: (workflow) => workflow.documentName ?? EMPTY_VALUE,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (workflow) => {
        const status = buildStatus(workflow.status);
        return <StatusIndicator type={status.type}>{status.label}</StatusIndicator>;
      },
    },
    { id: 'createdAt', header: 'Created', cell: (workflow) => formatDateTime(workflow.createdAt) },
    {
      id: 'updatedAt',
      header: 'Last updated',
      cell: (workflow) => formatDateTime(workflow.updatedAt),
    },
  ];
}

interface BuildWorkflowsTableProps {
  policyId: string;
  builds: UseQueryResult<BuildWorkflow[], ApiError>;
}

/** The policy's builds, refreshed while one runs; built without a capture. */
export function BuildWorkflowsTable({ policyId, builds }: BuildWorkflowsTableProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const cancelBuild = useCancelBuildWorkflow(policyId);
  const [selected, setSelected] = useState<BuildWorkflow[]>([]);
  const [isStarting, setIsStarting] = useState(false);
  const [deletingBuild, setDeletingBuild] = useState<BuildWorkflow>();
  const selectedId = selected[0]?.id;
  // The selection follows the refreshed rows, so its status is the current one
  const current = (builds.data ?? []).find((workflow) => workflow.id === selectedId);
  const isAnyRunning = (builds.data ?? []).some(({ status }) => isBuildRunning(status));

  if (builds.error) {
    return (
      <ResourceErrorAlert
        error={builds.error}
        resourceLabel="build workflows"
        onRetry={() => void builds.refetch()}
      />
    );
  }

  function cancel(): void {
    if (!current) return;
    cancelBuild.mutate(current.id, {
      onSuccess: () => notify({ type: 'success', content: `Cancelling build ${current.id}.` }),
      onError: (error) => reportError(error, 'Failed to cancel the build'),
    });
  }

  return (
    <>
      <Table
        items={builds.data ?? []}
        columnDefinitions={columnsOf(policyId)}
        loading={builds.isPending}
        loadingText="Loading build workflows"
        selectionType="single"
        selectedItems={current ? [current] : []}
        onSelectionChange={({ detail }) => setSelected(detail.selectedItems)}
        trackBy="id"
        ariaLabels={{
          selectionGroupLabel: 'Build workflow selection',
          itemSelectionLabel: (_selection, workflow) => `Select build ${workflow.id}`,
          tableLabel: 'Build workflows',
        }}
        header={
          <Header
            counter={`(${builds.data?.length ?? 0})`}
            description="A build checks the definition and makes its quality report. Tests run on a completed build. One build runs at a time, and a policy can have two builds, whatever their status, so delete one to start a third."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <DoubleClickGuard>
                  <Button
                    disabled={!current || !canCancelBuild(current.status)}
                    loading={cancelBuild.isPending}
                    onClick={cancel}
                  >
                    Cancel
                  </Button>
                </DoubleClickGuard>
                <Button
                  disabled={!current || isBuildRunning(current.status)}
                  disabledReason={current && 'Wait until the build ends, or cancel it.'}
                  onClick={() => setDeletingBuild(current)}
                >
                  Delete build
                </Button>
                <Button
                  disabled={isAnyRunning}
                  disabledReason="A build is running. Start another one when it has ended."
                  onClick={() => setIsStarting(true)}
                >
                  Start build
                </Button>
              </SpaceBetween>
            }
          >
            Build workflows
          </Header>
        }
        empty={
          <Box textAlign="center" color="inherit">
            <b>No build workflows</b>
            <Box variant="p" color="inherit">
              Start a build with a source document, or build the stored definition.
            </Box>
          </Box>
        }
      />
      {isStarting && <StartBuildModal policyId={policyId} onDismiss={() => setIsStarting(false)} />}
      {deletingBuild && (
        <DeleteBuildModal
          policyId={policyId}
          build={deletingBuild}
          onDismiss={() => setDeletingBuild(undefined)}
        />
      )}
    </>
  );
}
