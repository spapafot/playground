import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { ArnLink } from '../../../components/ArnLink';
import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { TagsTable } from '../../../components/TagsTable';
import { formatDateTime } from '../../../utils/format';
import { outputFormatLabel } from './metric-stream-model';
import { metricStreamPaths } from './metric-stream-paths';
import { ManageMetricStreamTagsModal } from './ManageMetricStreamTagsModal';
import { MetricStreamNotFound } from './MetricStreamNotFound';
import { MetricStreamStatus } from './MetricStreamStatus';
import { useDeleteMetricStream, useMetricStream } from './metric-streams-queries';
import type { MetricStreamDetail } from './metric-streams-types';
import { useMetricStreamActions } from './useMetricStreamActions';

type OpenModal = 'delete' | 'tags' | null;

const FILTER_MODE_TEXT = {
  all: 'All metrics',
  include: 'Include namespaces',
  exclude: 'Exclude namespaces',
} as const;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <div>{children}</div>
    </div>
  );
}

function CopyableArn({ label, arn }: { label: string; arn: string }) {
  return (
    <Field label={label}>
      {arn ? (
        <CopyableValue label={label} value={arn}>
          <ArnLink arn={arn} />
        </CopyableValue>
      ) : (
        '-'
      )}
    </Field>
  );
}

/** A metric stream (built without a capture): settings, metrics, statistics and tags. */
export function MetricStreamDetailPage() {
  const { name = '' } = useParams();
  const stream = useMetricStream(name);

  if (isNotFound(stream.error)) return <MetricStreamNotFound name={name} />;
  if (stream.error) {
    return (
      <ResourceErrorAlert
        error={stream.error}
        resourceLabel="metric stream"
        onRetry={() => void stream.refetch()}
      />
    );
  }
  if (!stream.data) return <LoadingState text="Loading metric stream" />;
  return <MetricStreamDetails stream={stream.data} />;
}

function MetricStreamDetails({ stream }: { stream: MetricStreamDetail }) {
  const navigate = useNavigate();
  const deleteStream = useDeleteMetricStream();
  const { changeState, isChangingState } = useMetricStreamActions();
  const [openModal, setOpenModal] = useState<OpenModal>(null);
  const isRunning = stream.state === 'running';

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => setOpenModal('delete')}>Delete</Button>
              <Button
                loading={isChangingState}
                onClick={() => changeState(stream.name, !isRunning)}
              >
                {isRunning ? 'Stop' : 'Start'}
              </Button>
              <Button
                variant="primary"
                onClick={() => navigate(metricStreamPaths.edit(stream.name))}
              >
                Edit
              </Button>
            </SpaceBetween>
          }
        >
          {stream.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Details</Header>}>
          <ColumnLayout columns={3} variant="text-grid">
            <SpaceBetween size="l">
              <Field label="State">
                <MetricStreamStatus state={stream.state} />
              </Field>
              <Field label="Output format">{outputFormatLabel(stream.outputFormat)}</Field>
              <Field label="Metrics to be streamed">{FILTER_MODE_TEXT[stream.filterMode]}</Field>
            </SpaceBetween>
            <SpaceBetween size="l">
              <CopyableArn label="Firehose stream ARN" arn={stream.firehoseArn} />
              <CopyableArn label="Service role ARN" arn={stream.roleArn} />
              <CopyableArn label="ARN" arn={stream.arn} />
            </SpaceBetween>
            <SpaceBetween size="l">
              <Field label="Created">{formatDateTime(stream.createdAt)}</Field>
              <Field label="Last updated">{formatDateTime(stream.updatedAt)}</Field>
            </SpaceBetween>
          </ColumnLayout>
        </Container>

        {stream.filterMode !== 'all' && (
          <Table
            variant="container"
            header={
              <Header variant="h2" counter={`(${stream.filters.length})`}>
                {stream.filterMode === 'include' ? 'Included namespaces' : 'Excluded namespaces'}
              </Header>
            }
            items={stream.filters}
            trackBy="namespace"
            columnDefinitions={[
              { id: 'namespace', header: 'Namespace', cell: (filter) => filter.namespace },
              {
                id: 'metricNames',
                header: 'Metric names',
                cell: (filter) =>
                  filter.metricNames.length > 0 ? filter.metricNames.join(', ') : 'All metrics',
              },
            ]}
          />
        )}

        <Table
          variant="container"
          header={
            <Header variant="h2" counter={`(${stream.additionalStatistics.length})`}>
              Additional statistics
            </Header>
          }
          items={stream.additionalStatistics}
          empty={
            <Box textAlign="center" color="text-body-secondary">
              No additional statistics. The stream sends minimum, maximum, sample count and sum.
            </Box>
          }
          columnDefinitions={[
            { id: 'namespace', header: 'Namespace', cell: (entry) => entry.namespace },
            { id: 'metricName', header: 'Metric name', cell: (entry) => entry.metricName },
            {
              id: 'statistics',
              header: 'Statistics',
              cell: (entry) => entry.statistics.join(', '),
            },
          ]}
        />

        <TagsTable
          tags={stream.tags}
          emptyDescription="No tags are associated with this metric stream."
          actions={<Button onClick={() => setOpenModal('tags')}>Manage tags</Button>}
        />
      </SpaceBetween>
      {openModal === 'delete' && (
        <DeleteResourceModal
          resourceType="metric stream"
          name={stream.name}
          deletion={deleteStream}
          variables={stream.name}
          onDismiss={() => setOpenModal(null)}
          onDeleted={() => navigate(metricStreamPaths.list)}
        >
          The stream stops sending metrics to its Firehose stream. The Firehose stream and the role
          are kept.
        </DeleteResourceModal>
      )}
      {openModal === 'tags' && (
        <ManageMetricStreamTagsModal
          streamName={stream.name}
          tags={stream.tags}
          onDismiss={() => setOpenModal(null)}
        />
      )}
    </ContentLayout>
  );
}
