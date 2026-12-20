import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { pipelineStatus } from './telemetry-labels';
import { telemetryPaths } from './telemetry-paths';
import { useDeleteTelemetryPipeline, useTelemetryPipelines } from './telemetry-queries';
import type { TelemetryPipelineSummary } from './telemetry-types';

// The dialog keeps the name itself: the refreshed list drops the pipeline before the delete reports
type OpenModal = { kind: 'delete'; name: string } | null;

function listText(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : EMPTY_VALUE;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<TelemetryPipelineSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (pipeline) => (
      <RouterLink href={telemetryPaths.editPipeline(pipeline.name)}>{pipeline.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (pipeline) => {
      const display = pipelineStatus(pipeline.status);
      return <StatusIndicator type={display.type}>{display.label}</StatusIndicator>;
    },
    sortingField: 'status',
  },
  { id: 'sources', header: 'Sources', cell: (pipeline) => listText(pipeline.sources) },
  {
    id: 'processors',
    header: 'Processors',
    cell: (pipeline) => pipeline.processorCount,
    sortingField: 'processorCount',
  },
  { id: 'sinks', header: 'Destinations', cell: (pipeline) => listText(pipeline.sinks) },
  {
    id: 'created',
    header: 'Created',
    cell: (pipeline) => formatDateTime(pipeline.created),
    sortingField: 'created',
  },
  {
    id: 'lastUpdated',
    header: 'Last updated',
    cell: (pipeline) => formatDateTime(pipeline.lastUpdated),
    sortingField: 'lastUpdated',
  },
];

/** Pipelines: telemetry pipelines that read, process and deliver telemetry. */
export function PipelinesTab() {
  const navigate = useNavigate();
  const pipelines = useTelemetryPipelines();
  const deletePipeline = useDeleteTelemetryPipeline();
  const [openModal, setOpenModal] = useState<OpenModal>(null);

  return (
    <>
      <ResourceTable<TelemetryPipelineSummary>
        variant="container"
        title="Pipelines"
        description="Pipelines read telemetry from a source, change it with processors and deliver it to destinations."
        query={pipelines}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={(pipeline) => pipeline.name}
        getName={(pipeline) => pipeline.name}
        getSearchTexts={(pipeline) => [pipeline.name, ...pipeline.sources, ...pipeline.sinks]}
        emptyTitle="No pipelines"
        emptyDescription="Create a pipeline to process telemetry before CloudWatch stores it."
        emptyAction={
          <Button onClick={() => navigate(telemetryPaths.createPipeline)}>Create pipeline</Button>
        }
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected}
              onClick={() => selected && setOpenModal({ kind: 'delete', name: selected.name })}
            >
              Delete
            </Button>
            <Button
              disabled={!selected}
              onClick={() => selected && navigate(telemetryPaths.editPipeline(selected.name))}
            >
              Edit
            </Button>
            <Button variant="primary" onClick={() => navigate(telemetryPaths.createPipeline)}>
              Create pipeline
            </Button>
          </SpaceBetween>
        )}
      />
      {openModal && (
        <DeleteResourceModal
          resourceType="pipeline"
          name={openModal.name}
          deletion={deletePipeline}
          variables={openModal.name}
          onDismiss={() => setOpenModal(null)}
        >
          The pipeline stops processing telemetry. Telemetry it already delivered is kept.
        </DeleteResourceModal>
      )}
    </>
  );
}
