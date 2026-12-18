import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { QueryState } from '../components/QueryState';
import { formatJsonText, formatTimeout } from '../lambda-format';
import {
  eventDetailsText,
  eventTypeLabel,
  ExecutionStatus,
  formatExecutionDuration,
  formatExecutionError,
} from './durable-execution-format';
import {
  isRunning,
  useDurableExecution,
  useDurableExecutionHistory,
  type DurableExecutionDetail,
  type DurableExecutionEvent,
} from './durable-executions-api';
import { StopExecutionModal } from './StopExecutionModal';

const EVENT_COLUMNS: TableProps.ColumnDefinition<DurableExecutionEvent>[] = [
  { id: 'eventId', header: 'ID', cell: (item) => item.eventId ?? EMPTY_VALUE },
  { id: 'type', header: 'Type', cell: (item) => eventTypeLabel(item.eventType) },
  { id: 'name', header: 'Name', cell: (item) => item.name ?? EMPTY_VALUE },
  { id: 'operation', header: 'Operation ID', cell: (item) => item.operationId ?? EMPTY_VALUE },
  { id: 'timestamp', header: 'Timestamp', cell: (item) => formatDateTime(item.timestamp) },
  {
    id: 'details',
    header: 'Details',
    cell: (item) => <Box variant="code">{eventDetailsText(item)}</Box>,
  },
];

function ExecutionDetails({ execution }: { execution: DurableExecutionDetail }) {
  return (
    <Container header={<Header variant="h2">Execution details</Header>}>
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Status', value: <ExecutionStatus status={execution.status} /> },
          {
            label: 'Execution ARN',
            value: <CopyableValue label="Execution ARN" value={execution.arn} />,
          },
          { label: 'Version', value: execution.version ?? EMPTY_VALUE },
          { label: 'Start time', value: formatDateTime(execution.startedAt) },
          { label: 'End time', value: formatDateTime(execution.endedAt) },
          {
            label: 'Duration',
            value: formatExecutionDuration(execution.startedAt, execution.endedAt),
          },
          {
            label: 'Execution timeout',
            value:
              execution.executionTimeout === null
                ? EMPTY_VALUE
                : formatTimeout(execution.executionTimeout),
          },
          {
            label: 'Retention period',
            value:
              execution.retentionPeriodInDays === null
                ? EMPTY_VALUE
                : `${execution.retentionPeriodInDays} ${execution.retentionPeriodInDays === 1 ? 'day' : 'days'}`,
          },
        ]}
      />
    </Container>
  );
}

function PayloadContainer({ title, payload }: { title: string; payload: string | null }) {
  return (
    <Container header={<Header variant="h2">{title}</Header>}>
      {payload === null ? (
        <Box color="text-body-secondary">{EMPTY_VALUE}</Box>
      ) : (
        <JsonBlock label={title} text={formatJsonText(payload)} showCopyButton />
      )}
    </Container>
  );
}

function ErrorContainer({ execution }: { execution: DurableExecutionDetail }) {
  const { error } = execution;
  if (!error) return null;
  return (
    <Container header={<Header variant="h2">Error</Header>}>
      <SpaceBetween size="s">
        <Box variant="code">{formatExecutionError(error)}</Box>
        {error.stackTrace.length > 0 && (
          <JsonBlock label="Stack trace" text={error.stackTrace.join('\n')} />
        )}
      </SpaceBetween>
    </Container>
  );
}

function EventHistory({
  functionName,
  execution,
}: {
  functionName: string;
  execution: DurableExecutionDetail;
}) {
  const { data, error, isPending, isFetching, refetch } = useDurableExecutionHistory(
    functionName,
    execution.arn,
    isRunning(execution.status),
  );
  return (
    <SpaceBetween size="s">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="event history"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        items={data ?? []}
        columnDefinitions={EVENT_COLUMNS}
        loading={isPending}
        loadingText="Loading event history"
        wrapLines
        ariaLabels={{ tableLabel: 'Event history' }}
        header={
          <Header
            variant="h2"
            counter={`(${data?.length ?? 0})`}
            description="The steps, waits and callbacks of the execution, oldest first."
            actions={
              <Button
                iconName="refresh"
                ariaLabel="Refresh event history"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            }
          >
            Event history
          </Header>
        }
        empty={<EmptyState title="No events" description="The execution has no events yet." />}
      />
    </SpaceBetween>
  );
}

/** One durable execution: its details, input and output, and its event history. */
export function DurableExecutionPage() {
  const { name: functionName = '', executionArn = '' } = useParams();
  const query = useDurableExecution(functionName, executionArn);
  const [isStopOpen, setIsStopOpen] = useState(false);
  return (
    <QueryState query={query} resourceLabel="durable execution">
      {(execution) => (
        <SpaceBetween size="l">
          <Header
            variant="h1"
            actions={
              <Button disabled={!isRunning(execution.status)} onClick={() => setIsStopOpen(true)}>
                Stop
              </Button>
            }
          >
            {execution.name}
          </Header>
          <ExecutionDetails execution={execution} />
          <ErrorContainer execution={execution} />
          <PayloadContainer title="Input" payload={execution.input} />
          <PayloadContainer title="Output" payload={execution.result} />
          <EventHistory functionName={functionName} execution={execution} />
          {isStopOpen && (
            <StopExecutionModal
              functionName={functionName}
              execution={execution}
              onDismiss={() => setIsStopOpen(false)}
            />
          )}
        </SpaceBetween>
      )}
    </QueryState>
  );
}
