import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { JsonBlock } from '../../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../../config';
import { formatEventTimestamp, formatMessageForDisplay, type TimeZoneMode } from '../logs-format';
import { formatQueryStatistics, insightsTimestampToIso } from './insights-model';
import type { QueryResult } from './insights-types';

const MESSAGE_FIELD = '@message';
const TIMESTAMP_FIELD = '@timestamp';
const TOGGLE_COLUMN_WIDTH = 52;
const ROW_NUMBER_COLUMN_WIDTH = 64;
const TIMESTAMP_COLUMN_WIDTH = 260;

interface ResultRow {
  key: string;
  number: number;
  record: Record<string, string>;
}

function formatFieldValue(field: string, value: string, timeZone: TimeZoneMode): string {
  if (field !== TIMESTAMP_FIELD) return value;
  const isoDate = insightsTimestampToIso(value);
  return isoDate ? formatEventTimestamp(isoDate, timeZone) : value;
}

/** An expanded record: every other field, then the whole message (pretty-printed JSON). */
function RecordDetail({
  record,
  timeZone,
}: {
  record: Record<string, string>;
  timeZone: TimeZoneMode;
}) {
  const otherFields = Object.entries(record).filter(([field]) => field !== MESSAGE_FIELD);
  const message = record[MESSAGE_FIELD];
  return (
    <div className="lc-logs-event-detail">
      <dl className="lc-insights-record-fields" aria-label="Fields of this record">
        {otherFields.map(([field, value]) => (
          <div key={field} className="lc-insights-record-field">
            <dt>{field}</dt>
            <dd>{formatFieldValue(field, value, timeZone)}</dd>
          </div>
        ))}
      </dl>
      {message !== undefined && (
        <JsonBlock text={formatMessageForDisplay(message)} label="Log event" showCopyButton />
      )}
    </div>
  );
}

interface InsightsResultsTableProps {
  result: QueryResult;
  timeZone: TimeZoneMode;
}

/**
 * The query results, built without a capture from the classic Logs Insights table: a row
 * number, one column per field, and a toggle that shows a record's fields and whole message.
 */
export function InsightsResultsTable({ result, timeZone }: InsightsResultsTableProps) {
  const [expandedKeys, setExpandedKeys] = useState<ReadonlySet<string>>(new Set());
  const rows: ResultRow[] = result.records.map((record, index) => ({
    key: `record-${index}`,
    number: index + 1,
    record,
  }));
  // Results of stats queries have no message to expand
  const isExpandable = result.fields.includes(MESSAGE_FIELD);
  const isEveryRowExpanded = rows.length > 0 && rows.every(({ key }) => expandedKeys.has(key));

  function toggleRow(key: string): void {
    setExpandedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  const toggleColumn: TableProps.ColumnDefinition<ResultRow> = {
    id: 'toggle',
    header: (
      <Button
        variant="icon"
        iconName={isEveryRowExpanded ? 'caret-down-filled' : 'caret-right-filled'}
        ariaLabel={isEveryRowExpanded ? 'Collapse all rows' : 'Expand all rows'}
        ariaExpanded={isEveryRowExpanded}
        disabled={rows.length === 0}
        onClick={() =>
          setExpandedKeys(isEveryRowExpanded ? new Set() : new Set(rows.map(({ key }) => key)))
        }
      />
    ),
    cell: (row) => (
      <Button
        variant="icon"
        iconName={expandedKeys.has(row.key) ? 'caret-down-filled' : 'caret-right-filled'}
        ariaLabel={expandedKeys.has(row.key) ? 'Collapse this record' : 'Expand this record'}
        ariaExpanded={expandedKeys.has(row.key)}
        onClick={() => toggleRow(row.key)}
      />
    ),
    width: TOGGLE_COLUMN_WIDTH,
    minWidth: TOGGLE_COLUMN_WIDTH,
    verticalAlign: 'top',
  };

  const fieldColumns = result.fields.map((field): TableProps.ColumnDefinition<ResultRow> => ({
    id: field,
    header: field,
    cell: (row) => {
      const value = row.record[field];
      const text = value === undefined ? EMPTY_VALUE : formatFieldValue(field, value, timeZone);
      if (field !== MESSAGE_FIELD) return <span className="lc-logs-event-text">{text}</span>;
      return (
        <>
          <span className="lc-logs-event-text lc-logs-event-message">{text}</span>
          {expandedKeys.has(row.key) && <RecordDetail record={row.record} timeZone={timeZone} />}
        </>
      );
    },
    width: field === TIMESTAMP_FIELD ? TIMESTAMP_COLUMN_WIDTH : undefined,
    verticalAlign: 'top',
  }));

  const columns: TableProps.ColumnDefinition<ResultRow>[] = [
    ...(isExpandable ? [toggleColumn] : []),
    {
      id: 'number',
      header: '#',
      cell: (row) => row.number,
      width: ROW_NUMBER_COLUMN_WIDTH,
      verticalAlign: 'top',
    },
    ...fieldColumns,
  ];

  return (
    <Table
      items={rows}
      trackBy="key"
      columnDefinitions={columns}
      contentDensity="compact"
      stripedRows
      resizableColumns
      wrapLines={false}
      header={
        <Header
          counter={`(${rows.length})`}
          description={formatQueryStatistics(result.statistics, rows.length).map((line) => (
            <Box key={line} variant="span" display="block" color="text-body-secondary">
              {line}
            </Box>
          ))}
        >
          Logs
        </Header>
      }
      empty={
        <EmptyState
          title="No results"
          description="No records match the query in the selected time range."
        />
      }
      ariaLabels={{ tableLabel: 'Query results' }}
    />
  );
}
