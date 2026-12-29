import Button from '@cloudscape-design/components/button';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { JsonBlock } from '../../../components/JsonBlock';
import { parseExactJson } from '../../../utils/json';
import type { ExecutionEvent } from '../stepfunctions-types';

import './execution.css';

const TOGGLE_COLUMN_WIDTH_PX = 48;
/** The members that hold a JSON document as text. The console shows them as part of the event. */
const DOCUMENT_MEMBERS: readonly string[] = ['input', 'output', 'parameters'];

function parseDocument(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return parseExactJson(value);
  } catch {
    // Also a text that was cut
    return value;
  }
}

function formatDetails(details: Record<string, unknown>): string {
  const readable = Object.entries(details).map(([member, value]) => [
    member,
    DOCUMENT_MEMBERS.includes(member) ? parseDocument(value) : value,
  ]);
  return JSON.stringify(Object.fromEntries(readable), null, 2);
}

/** A row of a table of events, or with `isDetails` the row under it that holds its details. */
export type EventTableRow<Row> = Row & { isDetails?: boolean };

interface EventDetails<Row> {
  items: EventTableRow<Row>[];
  columnDefinitions: TableProps.ColumnDefinition<EventTableRow<Row>>[];
  trackBy: (row: EventTableRow<Row>) => string;
}

/**
 * Tables of events whose rows open to the details of the event. The details are a row of their
 * own, so that they take the whole width and cover nothing.
 */
export function useEventDetails<Row extends { id: number }>(
  rows: readonly Row[],
  columns: readonly TableProps.ColumnDefinition<Row>[],
  eventOf: (row: Row) => ExecutionEvent,
): EventDetails<Row> {
  const [openIds, setOpenIds] = useState<ReadonlySet<number>>(new Set());

  function toggle(id: number): void {
    setOpenIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  const toggleColumn: TableProps.ColumnDefinition<EventTableRow<Row>> = {
    id: 'toggle',
    header: '',
    width: TOGGLE_COLUMN_WIDTH_PX,
    minWidth: TOGGLE_COLUMN_WIDTH_PX,
    verticalAlign: 'top',
    cell: (row) => {
      const { id } = row;
      if (row.isDetails) {
        return (
          <div className="sfn-event-details">
            <JsonBlock
              text={formatDetails(eventOf(row).details)}
              label={`Event ${id}`}
              showCopyButton
            />
          </div>
        );
      }
      const isOpen = openIds.has(id);
      return (
        <Button
          variant="inline-icon"
          iconName={isOpen ? 'angle-down' : 'angle-right'}
          ariaLabel={`Details of event ${id}`}
          ariaExpanded={isOpen}
          onClick={() => toggle(id)}
        />
      );
    },
  };

  return {
    items: rows.flatMap((row) =>
      openIds.has(row.id) ? [row, { ...row, isDetails: true }] : [row],
    ),
    columnDefinitions: [
      toggleColumn,
      ...columns.map((column) => ({
        ...column,
        cell: (row: EventTableRow<Row>) => (row.isDetails ? null : column.cell(row)),
      })),
    ],
    trackBy: ({ id, isDetails }) => (isDetails ? `${id}-details` : String(id)),
  };
}
