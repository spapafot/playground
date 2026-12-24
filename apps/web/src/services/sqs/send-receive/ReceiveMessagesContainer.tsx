import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import Pagination from '@cloudscape-design/components/pagination';
import ProgressBar from '@cloudscape-design/components/progress-bar';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useCallback, useState } from 'react';

import { useInvalidateQueues } from '../../../api/mutations';
import type { ApiError } from '../../../api/client';
import type { QueueDetail, ReceivedMessage } from '../../../api/types';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { TablePreferences } from '../../../components/TablePreferences';
import { useReportError } from '../../../shell/notifications';
import { countUtf8Bytes, formatByteCount, formatIsoMinute } from '../../../utils/format';
import { DeleteMessagesModal } from './DeleteMessagesModal';
import { MessageDetailsModal } from './MessageDetailsModal';
import { PollSettingsModal } from './PollSettingsModal';
import { DEFAULT_POLL_SETTINGS, useMessagePoller } from './use-message-poller';
import { matchCountText } from '../../../utils/match-count';

const MESSAGES_PAGE_SIZE = 25;
const RATE_DECIMALS = 1;

type OpenDialog =
  | { kind: 'none' }
  | { kind: 'poll-settings' }
  | { kind: 'details'; message: ReceivedMessage }
  | { kind: 'delete' };

const NO_DIALOG: OpenDialog = { kind: 'none' };

function compareSentTime(first: ReceivedMessage, second: ReceivedMessage): number {
  return (first.sentTimestamp ?? '').localeCompare(second.sentTimestamp ?? '');
}

function compareSize(first: ReceivedMessage, second: ReceivedMessage): number {
  return countUtf8Bytes(first.body) - countUtf8Bytes(second.body);
}

function matchesMessage(message: ReceivedMessage, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return (
    message.messageId.toLowerCase().includes(searchText) ||
    message.body.toLowerCase().includes(searchText)
  );
}

export function ReceiveMessagesContainer({ queue }: { queue: QueueDetail }) {
  const reportError = useReportError();
  const invalidateQueues = useInvalidateQueues();
  const [settings, setSettings] = useState(DEFAULT_POLL_SETTINGS);
  const [dialog, setDialog] = useState<OpenDialog>(NO_DIALOG);
  const [pageSize, setPageSize] = useState(MESSAGES_PAGE_SIZE);
  const [wrapLines, setWrapLines] = useState(false);

  const reportPollError = useCallback(
    (error: ApiError) => reportError(error, 'Failed to receive messages'),
    [reportError],
  );
  const refreshQueueCounters = useCallback(() => void invalidateQueues(), [invalidateQueues]);
  const poller = useMessagePoller({
    queueName: queue.name,
    settings,
    onError: reportPollError,
    onFinished: refreshQueueCounters,
  });

  const columnDefinitions: TableProps.ColumnDefinition<ReceivedMessage>[] = [
    {
      id: 'id',
      header: 'ID',
      cell: (message) => (
        <Link onFollow={() => setDialog({ kind: 'details', message })}>{message.messageId}</Link>
      ),
      sortingField: 'messageId',
      isRowHeader: true,
    },
    {
      id: 'sent',
      header: 'Sent',
      cell: (message) => formatIsoMinute(message.sentTimestamp),
      sortingComparator: compareSentTime,
    },
    {
      id: 'size',
      header: 'Size',
      cell: (message) => formatByteCount(countUtf8Bytes(message.body)),
      sortingComparator: compareSize,
    },
    {
      id: 'receiveCount',
      header: 'Receive count',
      cell: (message) => message.receiveCount,
      sortingField: 'receiveCount',
    },
  ];

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(poller.messages, {
      filtering: {
        filteringFunction: matchesMessage,
        empty: (
          <EmptyState
            title="No messages"
            description="To view messages in the queue, poll for messages."
            action={
              <Button disabled={poller.isPolling} onClick={poller.start}>
                Poll for messages
              </Button>
            }
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No messages match the search."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingComparator: compareSentTime } },
      },
      selection: { trackBy: 'messageId' },
    });

  // A message received again has a new receipt handle, and the collection keeps the old row
  const selectedIds = new Set(collectionProps.selectedItems?.map(({ messageId }) => messageId));
  const selectedMessages = poller.messages.filter(({ messageId }) => selectedIds.has(messageId));
  const singleSelectedMessage = selectedMessages.length === 1 ? selectedMessages[0] : undefined;
  const receivesPerSecond = poller.progress.receivesPerSecond.toFixed(RATE_DECIMALS);

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Receive messages" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={poller.isPolling}
                onClick={() => setDialog({ kind: 'poll-settings' })}
              >
                Edit poll settings
              </Button>
              <Button disabled={!poller.isPolling} onClick={poller.stop}>
                Stop polling
              </Button>
              <Button disabled={poller.isPolling} onClick={poller.start}>
                Poll for messages
              </Button>
            </SpaceBetween>
          }
        >
          Receive messages
        </Header>
      }
    >
      <SpaceBetween size="l">
        <KeyValuePairs
          columns={4}
          items={[
            { label: 'Messages available', value: queue.messagesAvailable },
            { label: 'Polling duration', value: settings.durationSeconds },
            { label: 'Maximum message count', value: settings.maxMessages },
            {
              label: 'Polling progress',
              value: (
                <ProgressBar
                  ariaLabel="Polling progress"
                  value={poller.progress.percent}
                  additionalInfo={`${receivesPerSecond} receives/second`}
                />
              ),
            },
          ]}
        />
        <Table
          {...collectionProps}
          variant="borderless"
          items={items}
          columnDefinitions={columnDefinitions}
          selectionType="multi"
          trackBy="messageId"
          wrapLines={wrapLines}
          loading={poller.isPolling && poller.messages.length === 0}
          loadingText="Polling for messages"
          ariaLabels={{
            selectionGroupLabel: 'Message selection',
            allItemsSelectionLabel: () => 'Select all messages',
            itemSelectionLabel: (_selection, message) => `Select message ${message.messageId}`,
            tableLabel: 'Messages',
          }}
          header={
            <Header
              variant="h3"
              counter={`(${poller.messages.length})`}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    disabled={!singleSelectedMessage}
                    onClick={() =>
                      singleSelectedMessage &&
                      setDialog({ kind: 'details', message: singleSelectedMessage })
                    }
                  >
                    View details
                  </Button>
                  <Button
                    disabled={selectedMessages.length === 0}
                    onClick={() => setDialog({ kind: 'delete' })}
                  >
                    Delete
                  </Button>
                </SpaceBetween>
              }
            >
              Messages
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Search messages"
              filteringAriaLabel="Search messages"
              countText={matchCountText(filteredItemsCount)}
            />
          }
          pagination={
            <Pagination
              {...paginationProps}
              ariaLabels={{
                nextPageLabel: 'Next page',
                previousPageLabel: 'Previous page',
                pageLabel: (pageNumber) => `Page ${pageNumber}`,
              }}
            />
          }
          preferences={
            <TablePreferences
              pageSize={pageSize}
              resourceLabel="messages"
              onPageSizeChange={setPageSize}
              wrapLines={{ value: wrapLines, onChange: setWrapLines }}
            />
          }
        />
      </SpaceBetween>
      {dialog.kind === 'poll-settings' && (
        <PollSettingsModal
          settings={settings}
          onSave={(newSettings) => {
            setSettings(newSettings);
            setDialog(NO_DIALOG);
          }}
          onDismiss={() => setDialog(NO_DIALOG)}
        />
      )}
      {dialog.kind === 'details' && (
        <MessageDetailsModal message={dialog.message} onDismiss={() => setDialog(NO_DIALOG)} />
      )}
      {dialog.kind === 'delete' && (
        <DeleteMessagesModal
          queueName={queue.name}
          messages={selectedMessages}
          onDeleted={(messageIds) => {
            poller.removeMessages(messageIds);
            void invalidateQueues();
          }}
          onDismiss={() => setDialog(NO_DIALOG)}
        />
      )}
    </Container>
  );
}
