import { useCollection } from '@cloudscape-design/collection-hooks';
import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useMemo, useState } from 'react';

import { ActionLink } from '../../../components/ActionLink';
import { EmptyState } from '../../../components/EmptyState';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { matchCountText } from '../../../utils/match-count';
import { formatArrival } from '../kinesis-format';
import type { StreamRecord } from '../kinesis-types';
import { decodeRecord } from './record-data';
import { RecordDataModal } from './RecordDataModal';
import { POSITION_LABELS } from './starting-position';
import type { ReadSession, useRecordReader } from './use-record-reader';
import './record-data.css';

/** A record can have megabytes, and the dialog shows all of it. */
const MAX_CELL_LENGTH = 200;

interface RecordRow {
  record: StreamRecord;
  partitionKey: string;
  text: string;
  arrivedAt: string;
  sequenceNumber: string;
}

function toRow(record: StreamRecord): RecordRow {
  return {
    record,
    partitionKey: record.partitionKey,
    text: decodeRecord(record.data).text,
    arrivedAt: record.arrivedAt ?? '',
    sequenceNumber: record.sequenceNumber,
  };
}

function shorten(text: string): string {
  if (text === '') return '(empty)';
  return text.length > MAX_CELL_LENGTH ? `${text.slice(0, MAX_CELL_LENGTH)}...` : text;
}

/** Numbers of up to 129 digits without leading zeros: the longer one is the higher one. */
function compareSequenceNumbers(first: RecordRow, second: RecordRow): number {
  return (
    first.sequenceNumber.length - second.sequenceNumber.length ||
    (first.sequenceNumber < second.sequenceNumber ? -1 : 1)
  );
}

function columnDefinitions(
  onOpen: (record: StreamRecord) => void,
): TableProps.ColumnDefinition<RecordRow>[] {
  return [
    {
      id: 'partitionKey',
      header: 'Partition key',
      cell: (row) => row.partitionKey,
      sortingField: 'partitionKey',
      width: 180,
    },
    {
      id: 'data',
      header: 'Data',
      cell: (row) => (
        <ActionLink
          ariaLabel={`Open the data of record ${row.sequenceNumber}`}
          onClick={() => onOpen(row.record)}
        >
          <span className="kinesis-record-text">{shorten(row.text)}</span>
        </ActionLink>
      ),
      width: 380,
    },
    {
      id: 'arrivedAt',
      header: 'Approximate arrival timestamp',
      cell: (row) => formatArrival(row.record.arrivedAt),
      sortingField: 'arrivedAt',
      width: 330,
    },
    {
      id: 'sequenceNumber',
      header: 'Sequence number',
      cell: (row) => row.sequenceNumber,
      sortingComparator: compareSequenceNumbers,
      width: 440,
    },
  ];
}

function readNote({ nextIterator, lastCount, lastReadAt }: ReadSession): string | undefined {
  if (nextIterator === null)
    return 'This is the end of the shard. It is closed, so no more follow.';
  if (lastCount > 0) return undefined;
  return `No new records at ${lastReadAt.toLocaleTimeString('en-GB')}. Choose Next records to look again.`;
}

export function RecordsTable({ reader }: { reader: ReturnType<typeof useRecordReader> }) {
  const { session, error, isReading, readNext } = reader;
  const [openedRecord, setOpenedRecord] = useState<StreamRecord>();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const rows = useMemo(() => (session?.records ?? []).map(toRow), [session]);
  const columns = useMemo(() => columnDefinitions(setOpenedRecord), []);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rows, {
      filtering: {
        fields: ['partitionKey', 'text', 'sequenceNumber'],
        empty: session ? (
          <EmptyState title="No records" description="The read brought no records." />
        ) : (
          <EmptyState
            title="No records"
            description="Records will show up after you choose a shard and a starting position."
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No records match the search."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {},
    });
  const note = session && readNote(session);

  return (
    <SpaceBetween size="m">
      {error && (
        <Alert type="error" header="Failed to read the records">
          {error.message}
        </Alert>
      )}
      {note && !isReading && !error && <Alert type="info">{note}</Alert>}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columns}
        trackBy="sequenceNumber"
        resizableColumns
        loading={isReading && !session}
        loadingText="Reading records"
        ariaLabels={{ tableLabel: 'Records' }}
        header={
          <Header
            variant="h2"
            counter={session && `(${rows.length})`}
            actions={
              <Button
                loading={isReading && session !== undefined}
                disabled={!session || session.nextIterator === null}
                onClick={readNext}
              >
                Next records
              </Button>
            }
            description={
              <>
                <Box variant="span" color="inherit" margin={{ right: 'l' }}>
                  Shard: {session?.shardId ?? EMPTY_VALUE}
                </Box>
                <Box variant="span" color="inherit">
                  Starting position: {session ? POSITION_LABELS[session.position] : EMPTY_VALUE}
                </Box>
              </>
            }
          >
            Records
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            disabled={!session}
            filteringPlaceholder="Find records"
            filteringAriaLabel="Filter records"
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
            resourceLabel="records"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {openedRecord && session && (
        <RecordDataModal
          record={openedRecord}
          shardId={session.shardId}
          onDismiss={() => setOpenedRecord(undefined)}
        />
      )}
    </SpaceBetween>
  );
}
