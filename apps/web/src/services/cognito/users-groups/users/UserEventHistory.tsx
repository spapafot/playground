import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatCognitoDateTime } from '../../cognito-format';
import { findSelectedRow } from '../../selected-row';
import { eventResponseDisplay, eventTypeLabel, riskLabel } from '../user-event-format';
import { formatValue } from '../user-format';
import { useSetEventFeedback, useUserAuthEvents } from '../users-groups-queries';
import type { EventFeedback, UserAuthEvent } from '../users-groups-types';

function locationOf(event: UserAuthEvent): string {
  const parts = [event.city, event.country].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(', ') : EMPTY_VALUE;
}

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<UserAuthEvent>[] = [
  {
    id: 'creationDate',
    header: 'Date and time',
    cell: (event) => formatCognitoDateTime(event.creationDate),
    isRowHeader: true,
  },
  { id: 'eventType', header: 'Event type', cell: (event) => eventTypeLabel(event.eventType) },
  {
    id: 'eventResponse',
    header: 'Response',
    cell: (event) => {
      const { type, label } = eventResponseDisplay(event.eventResponse);
      return <StatusIndicator type={type}>{label}</StatusIndicator>;
    },
  },
  { id: 'risk', header: 'Risk', cell: riskLabel },
  {
    id: 'challenges',
    header: 'Challenges',
    cell: (event) =>
      event.challenges.map(({ name, response }) => `${name}: ${response}`).join(', ') ||
      EMPTY_VALUE,
  },
  { id: 'ipAddress', header: 'IP address', cell: (event) => formatValue(event.ipAddress) },
  { id: 'deviceName', header: 'Device', cell: (event) => formatValue(event.deviceName) },
  { id: 'location', header: 'Location', cell: locationOf },
  { id: 'feedback', header: 'Feedback', cell: (event) => formatValue(event.feedback?.value) },
];

/**
 * The sign-in events that threat protection keeps, built without a capture. Only shown while the
 * pool's threat protection is on: AdminListUserAuthEvents fails otherwise.
 */
export function UserEventHistory({ poolId, userName }: { poolId: string; userName: string }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const query = useUserAuthEvents(poolId, userName);
  const setFeedback = useSetEventFeedback(poolId, userName);
  const events = query.data?.pages.flatMap((page) => page.authEvents) ?? [];
  const { items, collectionProps } = useCollection(events, { selection: { trackBy: 'eventId' } });
  const selectedEvent = findSelectedRow(events, collectionProps.selectedItems, 'eventId');

  function markAs(feedback: EventFeedback): void {
    if (!selectedEvent) return;
    setFeedback.mutate(
      { eventId: selectedEvent.eventId, feedback },
      {
        onSuccess: () =>
          notify({ type: 'success', content: `Event marked as ${feedback.toLowerCase()}.` }),
        onError: (error) => reportError(error, 'Failed to give feedback about the event'),
      },
    );
  }

  function feedbackButton(feedback: EventFeedback) {
    return (
      <Button
        disabled={!selectedEvent || selectedEvent.feedback?.value === feedback}
        loading={setFeedback.isPending && setFeedback.variables?.feedback === feedback}
        onClick={() => markAs(feedback)}
      >
        Mark as {feedback.toLowerCase()}
      </Button>
    );
  }

  if (query.error) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="user event history"
        onRetry={() => void query.refetch()}
      />
    );
  }
  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={COLUMN_DEFINITIONS}
      variant="container"
      selectionType="single"
      trackBy="eventId"
      wrapLines
      loading={query.isPending}
      loadingText="Loading events"
      ariaLabels={{
        selectionGroupLabel: 'Items selection',
        itemSelectionLabel: (_selection, event) =>
          `Select ${eventTypeLabel(event.eventType)} of ${formatCognitoDateTime(event.creationDate)}`,
        tableLabel: 'User event history',
      }}
      empty={
        <EmptyState
          title="No events"
          description="Events show here after the user signs in, signs up or resets a password with the Cognito API or an AWS SDK."
        />
      }
      header={
        <Header
          variant="h2"
          counter={`(${events.length}${query.hasNextPage ? '+' : ''})`}
          info={<InfoLink topic="User event history" />}
          description="The activity that threat protection evaluated. Your feedback marks an event as expected or as a risk. The emulator does not log sign-ins on its own sign-in pages."
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh user event history"
                loading={query.isRefetching}
                onClick={() => void query.refetch()}
              />
              {feedbackButton('Valid')}
              {feedbackButton('Invalid')}
            </SpaceBetween>
          }
        >
          User event history
        </Header>
      }
      footer={
        query.hasNextPage ? (
          <Button loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            Load more events
          </Button>
        ) : undefined
      }
    />
  );
}
