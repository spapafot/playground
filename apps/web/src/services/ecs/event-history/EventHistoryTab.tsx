import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { MetricTimeRangeControl } from '../../../components/MetricTimeRangeControl';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink, useFollowLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { formatEcsStatus, statusIndicatorType } from '../clusters/clusters-format';
import { ecsPaths } from '../ecs-paths';
import {
  useClusterEvents,
  useEventCapture,
  useSetEventCapture,
  type ClusterEvent,
  type EventCapture,
} from './event-history-queries';
import { TurnOffEventCaptureModal } from './TurnOffEventCaptureModal';

const ALL_EVENT_TYPES: SelectProps.Option = { value: '', label: 'All event types' };
const EVENT_TYPE_OPTIONS: SelectProps.Option[] = [
  ALL_EVENT_TYPES,
  ...['Task State Change', 'Service Action', 'Deployment State Change'].map((eventType) => ({
    value: eventType,
    label: formatEcsStatus(eventType),
  })),
];

function ResourceCell({ cluster, event }: { cluster: string; event: ClusterEvent }) {
  const { resourceType, resourceName } = event;
  if (resourceType === 'task') {
    return <RouterLink href={ecsPaths.task(cluster, resourceName)}>{resourceName}</RouterLink>;
  }
  if (resourceType === 'service') {
    return <RouterLink href={ecsPaths.service(cluster, resourceName)}>{resourceName}</RouterLink>;
  }
  return resourceName || EMPTY_VALUE;
}

function columnDefinitions(cluster: string): TableProps.ColumnDefinition<ClusterEvent>[] {
  return [
    {
      id: 'time',
      header: 'Time',
      cell: ({ time }) => formatDateTime(time),
      sortingField: 'time',
      width: 180,
      isRowHeader: true,
    },
    {
      id: 'eventType',
      header: 'Event type',
      cell: ({ eventType }) => formatEcsStatus(eventType),
      sortingField: 'eventType',
      width: 170,
    },
    {
      id: 'resource',
      header: 'Resource',
      cell: (event) => <ResourceCell cluster={cluster} event={event} />,
      sortingField: 'resourceName',
      width: 190,
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ status }) =>
        status ? (
          <StatusIndicator type={statusIndicatorType(status)}>
            {formatEcsStatus(status)}
          </StatusIndicator>
        ) : (
          EMPTY_VALUE
        ),
      sortingField: 'status',
      width: 170,
    },
    // The last column takes the width that is left; an error of a container can be long
    {
      id: 'reason',
      header: 'Reason',
      cell: ({ reason }) => reason ?? EMPTY_VALUE,
      minWidth: 300,
    },
  ];
}

function EventCaptureOff({ cluster }: { cluster: string }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const setEventCapture = useSetEventCapture(cluster);

  function turnOn(): void {
    setEventCapture.mutate(true, {
      onSuccess: () =>
        notify({ type: 'success', content: `Event capture was turned on for ${cluster}.` }),
      onError: (error) => reportError(error, 'Failed to turn on event capture'),
    });
  }

  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Event history" />}>
          Event history
        </Header>
      }
    >
      <EmptyState
        title="Event capture is turned off"
        description="Turn it on to save the task, service and deployment events of this cluster. An Amazon EventBridge rule sends them to a log group in Amazon CloudWatch Logs."
        action={
          <Button loading={setEventCapture.isPending} onClick={turnOn}>
            Turn on event capture
          </Button>
        }
      />
    </Container>
  );
}

interface EventsTableProps {
  cluster: string;
  eventCapture: EventCapture;
}

function EventsTable({ cluster, eventCapture }: EventsTableProps) {
  const { logGroupName } = eventCapture;
  const followLink = useFollowLink();
  const [rangeId, setRangeId] = useState<MetricTimeRangeId>('3h');
  const [eventType, setEventType] = useState('');
  const [isTurningOff, setIsTurningOff] = useState(false);
  const events = useClusterEvents(cluster, rangeId);
  const cloudWatchHref = cloudwatchPaths.logGroup(logGroupName);

  return (
    <SpaceBetween size="m">
      <ResourceTable<ClusterEvent>
        title="Events"
        variant="container"
        isDescending
        info={<InfoLink topic="Event history" />}
        description={
          events.data?.isTruncated
            ? `Only the newest ${events.data.events.length} events of this time range are shown.`
            : 'What happened to the tasks, services and deployments of this cluster.'
        }
        query={{
          ...events,
          data: events.data?.events.filter((event) => !eventType || event.eventType === eventType),
        }}
        columnDefinitions={columnDefinitions(cluster)}
        getKey={({ id }) => id}
        getName={({ resourceName }) => resourceName}
        getSearchTexts={({ resourceName, status, reason }) => [
          resourceName,
          formatEcsStatus(status),
          reason ?? '',
        ]}
        emptyTitle="No events"
        emptyDescription="No events to display for this time range."
        filters={
          <SpaceBetween direction="horizontal" size="xs">
            <Select
              ariaLabel="Filter by event type"
              selectedOption={
                EVENT_TYPE_OPTIONS.find((option) => option.value === eventType) ?? ALL_EVENT_TYPES
              }
              options={EVENT_TYPE_OPTIONS}
              onChange={({ detail }) => setEventType(detail.selectedOption.value ?? '')}
            />
            <MetricTimeRangeControl value={rangeId} onChange={setRangeId} />
          </SpaceBetween>
        }
        renderActions={() => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button href={cloudWatchHref} onFollow={followLink}>
              View in CloudWatch
            </Button>
            <Button onClick={() => setIsTurningOff(true)}>Turn off event capture</Button>
          </SpaceBetween>
        )}
      />
      {isTurningOff && (
        <TurnOffEventCaptureModal
          cluster={cluster}
          eventCapture={eventCapture}
          onDismiss={() => setIsTurningOff(false)}
        />
      )}
    </SpaceBetween>
  );
}

/** The cluster's Event history tab, built without a capture. */
export function EventHistoryTab({ cluster }: { cluster: string }) {
  const { data: eventCapture, error, refetch } = useEventCapture(cluster);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="event history"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!eventCapture) return <LoadingState text="Loading event history" />;
  return eventCapture.isOn ? (
    <EventsTable cluster={cluster} eventCapture={eventCapture} />
  ) : (
    <EventCaptureOff cluster={cluster} />
  );
}
