import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import type { CellValue } from '../connections-types';
import { downloadCsv, toCsv } from './csv';

export type StatementStatus = 'running' | 'success' | 'failed';

/** One row of the Output tab's Statements table. */
export interface StatementRow {
  id: string;
  start: string;
  statement: string;
  status: StatementStatus;
  response: string;
  durationMs: number | null;
}

export interface ResultSet {
  id: string;
  statement: string;
  columns: string[];
  records: CellValue[][];
}

const OUTPUT_TAB_ID = 'output';
const PAGINATION_LABELS = {
  nextPageLabel: 'Next page',
  previousPageLabel: 'Previous page',
  pageLabel: (pageNumber: number) => `Page ${pageNumber}`,
};

const STATUS_LABELS: Record<
  StatementStatus,
  { type: 'in-progress' | 'success' | 'error'; text: string }
> = {
  running: { type: 'in-progress', text: 'Running' },
  success: { type: 'success', text: 'Success' },
  failed: { type: 'error', text: 'Failed' },
};

export function formatCell(value: CellValue): string {
  if (value === null) return 'NULL';
  return String(value);
}

function formatDuration(durationMs: number | null): string {
  return durationMs === null ? EMPTY_VALUE : `${durationMs} ms`;
}

function matchesText(fields: readonly string[], filteringText: string): boolean {
  const search = filteringText.trim().toLowerCase();
  return fields.some((field) => field.toLowerCase().includes(search));
}

const STATEMENT_COLUMNS: TableProps.ColumnDefinition<StatementRow>[] = [
  { id: 'start', header: 'Start', cell: (row) => formatDateTime(row.start) },
  {
    id: 'statement',
    header: 'Statement',
    cell: (row) => <Box variant="code">{row.statement}</Box>,
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (row) => (
      <StatusIndicator type={STATUS_LABELS[row.status].type}>
        {STATUS_LABELS[row.status].text}
      </StatusIndicator>
    ),
  },
  { id: 'response', header: 'Response', cell: (row) => row.response },
  { id: 'duration', header: 'Duration', cell: (row) => formatDuration(row.durationMs) },
];

function StatementsTable({ rows }: { rows: readonly StatementRow[] }) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const { items, collectionProps, filterProps, paginationProps } = useCollection([...rows], {
    filtering: {
      filteringFunction: (row, text) => matchesText([row.statement, row.response], text),
      empty: (
        <Box textAlign="center" color="inherit">
          <b>Empty results</b>
          <Box variant="p" color="inherit">
            You haven&apos;t finished running any queries yet.
          </Box>
        </Box>
      ),
      noMatch: (
        <Box textAlign="center" color="inherit">
          <b>No matches</b>
        </Box>
      ),
    },
    pagination: { pageSize },
  });

  function exportStatements(): void {
    downloadCsv(
      'statements.csv',
      toCsv(
        ['Start', 'Statement', 'Status', 'Response', 'Duration'],
        rows.map((row) => [
          row.start,
          row.statement,
          STATUS_LABELS[row.status].text,
          row.response,
          formatDuration(row.durationMs),
        ]),
      ),
    );
  }

  return (
    <Table
      {...collectionProps}
      items={items}
      columnDefinitions={STATEMENT_COLUMNS}
      variant="container"
      wrapLines
      ariaLabels={{ tableLabel: 'Statements' }}
      header={
        <Header
          counter={`(${rows.length})`}
          actions={
            <Button disabled={rows.length === 0} onClick={exportStatements}>
              Export to csv
            </Button>
          }
        >
          Statements
        </Header>
      }
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Search rows"
          filteringAriaLabel="Search rows"
        />
      }
      pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
      preferences={
        <TablePreferences
          pageSize={pageSize}
          resourceLabel="statements"
          onPageSizeChange={setPageSize}
        />
      }
    />
  );
}

interface ResultRow {
  index: number;
  cells: string[];
}

function ResultSetTable({ resultSet }: { resultSet: ResultSet }) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const rows: ResultRow[] = resultSet.records.map((record, index) => ({
    index,
    cells: record.map(formatCell),
  }));
  const { items, collectionProps, filterProps, paginationProps } = useCollection(rows, {
    filtering: {
      filteringFunction: (row, text) => matchesText(row.cells, text),
      empty: (
        <Box textAlign="center" color="inherit">
          <b>No rows</b>
          <Box variant="p" color="inherit">
            The statement returned no rows.
          </Box>
        </Box>
      ),
      noMatch: (
        <Box textAlign="center" color="inherit">
          <b>No matches</b>
        </Box>
      ),
    },
    pagination: { pageSize },
  });
  const columnDefinitions: TableProps.ColumnDefinition<ResultRow>[] = resultSet.columns.map(
    (column, columnIndex) => ({
      id: `column-${columnIndex}`,
      header: column,
      cell: (row) => row.cells[columnIndex] ?? '',
    }),
  );

  return (
    <Table
      {...collectionProps}
      items={items}
      trackBy={(row) => String(row.index)}
      columnDefinitions={columnDefinitions}
      variant="container"
      resizableColumns
      ariaLabels={{ tableLabel: 'Rows' }}
      header={
        <Header
          counter={`(${rows.length})`}
          description={<Box variant="code">{resultSet.statement}</Box>}
          actions={
            <Button
              onClick={() =>
                downloadCsv(
                  'result-set.csv',
                  toCsv(
                    resultSet.columns,
                    rows.map((row) => row.cells),
                  ),
                )
              }
            >
              Export to csv
            </Button>
          }
        >
          Rows
        </Header>
      }
      filter={
        <TextFilter
          {...filterProps}
          filteringPlaceholder="Search rows"
          filteringAriaLabel="Search rows"
        />
      }
      pagination={<Pagination {...paginationProps} ariaLabels={PAGINATION_LABELS} />}
      preferences={
        <TablePreferences pageSize={pageSize} resourceLabel="rows" onPageSizeChange={setPageSize} />
      }
    />
  );
}

interface ResultTabsProps {
  statements: readonly StatementRow[];
  resultSets: readonly ResultSet[];
  activeTabId: string;
  onChange: (tabId: string) => void;
}

/** "Output", then a "Result set <n>" tab for each statement that returned rows. */
export function ResultTabs({ statements, resultSets, activeTabId, onChange }: ResultTabsProps) {
  const tabIds = [OUTPUT_TAB_ID, ...resultSets.map((resultSet) => resultSet.id)];
  return (
    <Tabs
      ariaLabel="Result tabs"
      activeTabId={tabIds.includes(activeTabId) ? activeTabId : OUTPUT_TAB_ID}
      onChange={({ detail }) => onChange(detail.activeTabId)}
      tabs={[
        {
          id: OUTPUT_TAB_ID,
          label: 'Output',
          content: <StatementsTable rows={statements} />,
        },
        ...resultSets.map((resultSet, index) => ({
          id: resultSet.id,
          label: `Result set ${index + 1}`,
          content: <ResultSetTable resultSet={resultSet} />,
        })),
      ]}
    />
  );
}

export { OUTPUT_TAB_ID };
