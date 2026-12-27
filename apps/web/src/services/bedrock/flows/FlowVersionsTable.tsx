import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { StatusCell } from '../components/StatusCell';
import { DeleteFlowVersionModal } from './DeleteFlowModals';
import { flowStatusDisplay } from './flow-format';
import { flowPaths } from './flow-paths';
import { useFlowVersions, usePublishFlowVersion } from './flow-queries';
import type { FlowSummary, FlowVersionSummary } from './flow-types';

/** Kept out of the columns: the table needs the same function on every render. */
function compareVersions(first: FlowVersionSummary, second: FlowVersionSummary): number {
  return Number(first.version) - Number(second.version);
}

function columnsFor(flowId: string): TableProps.ColumnDefinition<FlowVersionSummary>[] {
  return [
    {
      id: 'version',
      header: 'Version',
      cell: ({ version }) => (
        <RouterLink href={flowPaths.version(flowId, version)}>{`Version ${version}`}</RouterLink>
      ),
      sortingComparator: compareVersions,
      isRowHeader: true,
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ status }) => <StatusCell status={flowStatusDisplay(status)} />,
      sortingField: 'status',
    },
    {
      id: 'createdAt',
      header: 'Creation time',
      cell: ({ createdAt }) => formatDateTime(createdAt),
      sortingField: 'createdAt',
    },
  ];
}

/** The "Versions" section of the flow details. */
export function FlowVersionsTable({ flow }: { flow: FlowSummary }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const query = useFlowVersions(flow.id);
  const publishVersion = usePublishFlowVersion(flow.id);
  const [deletingVersion, setDeletingVersion] = useState<string | null>(null);

  function publish(): void {
    publishVersion.mutate(undefined, {
      onSuccess: ({ version }) =>
        notify({ type: 'success', content: `Version ${version} of ${flow.name} published.` }),
      onError: (error) => reportError(error, 'Failed to publish version'),
    });
  }

  return (
    <>
      <ResourceTable
        title="Versions"
        variant="container"
        query={query}
        columnDefinitions={columnsFor(flow.id)}
        getKey={({ version }) => version}
        getName={({ version }) => `Version ${version}`}
        getSearchTexts={({ version }) => [`Version ${version}`]}
        emptyTitle="No versions"
        emptyDescription="Publish a version to use this flow in an application."
        isSelectable
        isDescending
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              ariaLabel="Delete version"
              disabled={!selected}
              onClick={() => setDeletingVersion(selected?.version ?? null)}
            >
              Delete
            </Button>
            <DoubleClickGuard>
              <Button
                loading={publishVersion.isPending}
                disabled={flow.status !== 'Prepared'}
                disabledReason="A version is a snapshot of the working draft, which has to be prepared without errors first."
                onClick={publish}
              >
                Publish version
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        )}
      />
      {deletingVersion !== null && (
        <DeleteFlowVersionModal
          flow={flow}
          version={deletingVersion}
          onDismiss={() => setDeletingVersion(null)}
        />
      )}
    </>
  );
}
