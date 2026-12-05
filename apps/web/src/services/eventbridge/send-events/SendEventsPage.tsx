import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { CopyableValue } from '../../../components/CopyableValue';
import { FormActions } from '../../../components/FormActions';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  BUS_QUERY_PARAMETER,
  DEFAULT_EVENT_BUS_NAME,
  eventbridgePaths,
} from '../eventbridge-paths';
import { useEventBuses, usePutEvents } from '../eventbridge-queries';
import { EventEntryContainer } from './EventEntryContainer';
import {
  buildSendResultFlash,
  createEntryDraft,
  type EventEntryDraft,
  type EventEntryErrors,
  formatEntryError,
  hasEntryErrors,
  isFailedResult,
  MAX_EVENT_ENTRIES,
  type SentEventRow,
  toEventEntryInput,
  toSentEventRows,
  validateEntry,
} from './send-events-model';

const NO_ERRORS: EventEntryErrors = { resources: {} };

const RESULT_COLUMNS: TableProps.ColumnDefinition<SentEventRow>[] = [
  { id: 'entry', header: 'Entry', cell: (row) => row.entryNumber, isRowHeader: true },
  { id: 'eventBus', header: 'Event bus', cell: (row) => row.eventBusName },
  {
    id: 'eventId',
    header: 'Event ID',
    cell: (row) =>
      row.result.eventId ? (
        <CopyableValue label="Event ID" value={row.result.eventId} />
      ) : (
        EMPTY_VALUE
      ),
  },
  {
    id: 'status',
    header: 'Status',
    cell: (row) =>
      isFailedResult(row.result) ? (
        <StatusIndicator type="error">Failed</StatusIndicator>
      ) : (
        <StatusIndicator type="success">Sent</StatusIndicator>
      ),
  },
  { id: 'error', header: 'Error', cell: (row) => formatEntryError(row.result) },
];

export function SendEventsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialEventBusName = searchParams.get(BUS_QUERY_PARAMETER) || DEFAULT_EVENT_BUS_NAME;
  const { notify } = useNotifications();
  const reportError = useReportError();
  const eventBusesQuery = useEventBuses();
  const putEvents = usePutEvents();
  const [entries, setEntries] = useState<EventEntryDraft[]>(() => [
    createEntryDraft(initialEventBusName),
  ]);
  // Errors stay hidden until the first send, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [sentRows, setSentRows] = useState<SentEventRow[]>();

  const eventBusNames = (eventBusesQuery.data ?? []).map((eventBus) => eventBus.name);
  const entryErrors = entries.map(validateEntry);

  function changeEntry(key: number, changes: Partial<EventEntryDraft>): void {
    setEntries((current) =>
      current.map((entry) => (entry.key === key ? { ...entry, ...changes } : entry)),
    );
  }

  function addEntry(): void {
    setEntries((current) => [...current, createEntryDraft(initialEventBusName)]);
  }

  function removeEntry(key: number): void {
    setEntries((current) => current.filter((entry) => entry.key !== key));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (entryErrors.some(hasEntryErrors)) {
      return;
    }
    const inputs = entries.map(toEventEntryInput);
    putEvents.mutate(inputs, {
      onSuccess: (result) => {
        notify({ id: 'send-events-result', ...buildSendResultFlash(inputs.length, result) });
        setSentRows(toSentEventRows(inputs, result));
      },
      onError: (error) => reportError(error, 'Failed to send events'),
    });
  }

  return (
    <SpaceBetween size="l">
      {eventBusesQuery.error && (
        <ResourceErrorAlert
          error={eventBusesQuery.error}
          resourceLabel="event buses"
          onRetry={() => void eventBusesQuery.refetch()}
        />
      )}
      <form onSubmit={submit} noValidate>
        <Form
          header={<Header variant="h1">Send events</Header>}
          actions={
            <FormActions
              submitLabel="Send"
              isSubmitting={putEvents.isPending}
              onCancel={() => navigate(eventbridgePaths.eventBuses)}
            />
          }
        >
          <SpaceBetween size="l">
            {entries.map((entry, index) => (
              <EventEntryContainer
                key={entry.key}
                entry={entry}
                entryNumber={index + 1}
                errors={hasSubmitted ? (entryErrors[index] ?? NO_ERRORS) : NO_ERRORS}
                eventBusNames={eventBusNames}
                isLoadingEventBuses={eventBusesQuery.isPending}
                canRemove={entries.length > 1}
                onChange={(changes) => changeEntry(entry.key, changes)}
                onRemove={() => removeEntry(entry.key)}
              />
            ))}
            <SpaceBetween size="xs">
              <div>
                <Button
                  formAction="none"
                  disabled={entries.length >= MAX_EVENT_ENTRIES}
                  onClick={addEntry}
                >
                  Add event entry
                </Button>
              </div>
              <Box variant="small" color="text-body-secondary">
                You can add up to {MAX_EVENT_ENTRIES} entries.
              </Box>
            </SpaceBetween>
          </SpaceBetween>
        </Form>
      </form>
      {sentRows && (
        <Table
          items={sentRows}
          columnDefinitions={RESULT_COLUMNS}
          trackBy="entryNumber"
          ariaLabels={{ tableLabel: 'Results' }}
          header={<Header counter={`(${sentRows.length})`}>Results</Header>}
        />
      )}
    </SpaceBetween>
  );
}
