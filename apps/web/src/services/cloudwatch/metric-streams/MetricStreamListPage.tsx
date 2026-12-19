import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { firehoseStreamName, outputFormatLabel } from './metric-stream-model';
import { metricStreamPaths } from './metric-stream-paths';
import { MetricStreamStatus } from './MetricStreamStatus';
import { useDeleteMetricStream, useMetricStreams } from './metric-streams-queries';
import type { MetricStreamSummary } from './metric-streams-types';
import { useMetricStreamActions } from './useMetricStreamActions';

// The dialog keeps the name itself: the refreshed list drops the stream, and with it the
// selection, before the delete reports its success
type OpenModal = { kind: 'delete'; name: string } | null;

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<MetricStreamSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    cell: (stream) => (
      <RouterLink href={metricStreamPaths.stream(stream.name)}>{stream.name}</RouterLink>
    ),
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'state',
    header: 'State',
    cell: (stream) => <MetricStreamStatus state={stream.state} />,
    sortingField: 'state',
  },
  {
    id: 'outputFormat',
    header: 'Output format',
    cell: (stream) => outputFormatLabel(stream.outputFormat),
    sortingField: 'outputFormat',
  },
  {
    id: 'destination',
    header: 'Destination',
    cell: (stream) => (stream.firehoseArn ? firehoseStreamName(stream.firehoseArn) : '-'),
    sortingField: 'firehoseArn',
  },
  {
    id: 'createdAt',
    header: 'Created',
    cell: (stream) => formatDateTime(stream.createdAt),
    sortingField: 'createdAt',
  },
  {
    id: 'updatedAt',
    header: 'Last updated',
    cell: (stream) => formatDateTime(stream.updatedAt),
    sortingField: 'updatedAt',
  },
];

/** Metrics > Streams (built without a capture). */
export function MetricStreamListPage() {
  const navigate = useNavigate();
  const streams = useMetricStreams();
  const deleteStream = useDeleteMetricStream();
  const { changeState, isChangingState } = useMetricStreamActions();
  const [openModal, setOpenModal] = useState<OpenModal>(null);

  const createButton = (
    <Button variant="primary" onClick={() => navigate(metricStreamPaths.create)}>
      Create metric stream
    </Button>
  );

  return (
    <>
      <ResourceTable<MetricStreamSummary>
        title="Metric streams"
        description="Metric streams send CloudWatch metrics continuously to an Amazon Data Firehose stream."
        query={streams}
        columnDefinitions={COLUMN_DEFINITIONS}
        getKey={(stream) => stream.name}
        getName={(stream) => stream.name}
        getSearchTexts={(stream) => [stream.name, stream.firehoseArn, stream.outputFormat]}
        emptyTitle="No metric streams"
        emptyDescription="No metric streams to display."
        emptyAction={
          <Button onClick={() => navigate(metricStreamPaths.create)}>Create metric stream</Button>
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
              disabled={!selected || selected.state !== 'running' || isChangingState}
              onClick={() => selected && changeState(selected.name, false)}
            >
              Stop
            </Button>
            <Button
              disabled={!selected || selected.state === 'running' || isChangingState}
              onClick={() => selected && changeState(selected.name, true)}
            >
              Start
            </Button>
            {createButton}
          </SpaceBetween>
        )}
      />
      {openModal && (
        <DeleteResourceModal
          resourceType="metric stream"
          name={openModal.name}
          deletion={deleteStream}
          variables={openModal.name}
          onDismiss={() => setOpenModal(null)}
        >
          The stream stops sending metrics to its Firehose stream. The Firehose stream and the role
          are kept.
        </DeleteResourceModal>
      )}
    </>
  );
}
