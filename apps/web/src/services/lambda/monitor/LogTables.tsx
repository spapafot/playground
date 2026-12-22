import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useExpensiveInvocations, useFailedInvocations } from '../lambda-queries';
import type { ExpensiveInvocation, FailedInvocation } from '../lambda-types';
import { LogStreamLink, RequestIdValue, TimestampValue } from './LogCells';

type Numbered<Item> = Item & { index: number };

const expensiveColumns = (
  logGroup: string,
): TableProps.ColumnDefinition<Numbered<ExpensiveInvocation>>[] => [
  { id: 'index', header: '#', cell: (item) => item.index },
  {
    id: 'timestamp',
    header: 'Timestamp',
    cell: (item) => <TimestampValue value={item.timestamp} />,
  },
  {
    id: 'requestId',
    header: 'RequestId',
    cell: (item) => <RequestIdValue value={item.requestId} />,
  },
  {
    id: 'logStream',
    header: 'LogStream',
    cell: (item) => <LogStreamLink logGroup={logGroup} name={item.logStreamName} />,
  },
  { id: 'billedDuration', header: 'BilledDurationInMS', cell: (item) => item.billedDurationMs },
  { id: 'memorySet', header: 'MemorySetInMB', cell: (item) => item.memorySizeMb },
  {
    id: 'gbSeconds',
    header: 'BilledDurationInGBSeconds',
    cell: (item) => item.billedGbSeconds,
  },
];

const failedColumns = (
  logGroup: string,
): TableProps.ColumnDefinition<Numbered<FailedInvocation>>[] => [
  { id: 'index', header: '#', cell: (item) => item.index },
  {
    id: 'timestamp',
    header: 'Timestamp',
    cell: (item) => <TimestampValue value={item.timestamp} />,
  },
  {
    id: 'requestId',
    header: 'RequestId',
    cell: (item) => <RequestIdValue value={item.requestId} />,
  },
  {
    id: 'logStream',
    header: 'LogStream',
    cell: (item) => <LogStreamLink logGroup={logGroup} name={item.logStreamName} />,
  },
  { id: 'message', header: 'Message', cell: (item) => <Box variant="code">{item.message}</Box> },
];

interface LogTableProps<Item> {
  title: string;
  result: UseQueryResult<Item[], ApiError>;
  columns: TableProps.ColumnDefinition<Numbered<Item>>[];
}

/** One Logs Insights widget of the console's dashboard, with its "No data found." state. */
function LogTable<Item>({ title, result, columns }: LogTableProps<Item>) {
  const { data, error, isPending, isFetching, refetch } = result;
  const items = (data ?? []).map((item, index) => ({ ...item, index: index + 1 }));
  return (
    <SpaceBetween size="s">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel={title} onRetry={() => void refetch()} />
      )}
      <Table
        items={items}
        columnDefinitions={columns}
        loading={isPending}
        loadingText="Running the Logs Insights query"
        variant="embedded"
        wrapLines
        ariaLabels={{ tableLabel: title }}
        header={
          <Header
            variant="h3"
            actions={
              <Button
                iconName="refresh"
                ariaLabel={`Refresh ${title}`}
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
            }
          >
            {title}
          </Header>
        }
        empty={
          <Box textAlign="center" color="inherit">
            <Box variant="strong" color="inherit">
              No data found.
            </Box>
            <Box variant="p" color="inherit">
              Try adjusting the dashboard time range or log query.
            </Box>
          </Box>
        }
      />
    </SpaceBetween>
  );
}

interface LogTablesProps {
  functionName: string;
  logGroup: string;
  range: MetricTimeRangeId;
  version?: string;
}

/** The two Logs Insights tables under "Recent invocations", for the dashboard's time range. */
export function InsightsLogTables({ functionName, logGroup, range, version }: LogTablesProps) {
  const expensive = useExpensiveInvocations(functionName, range, version);
  const failed = useFailedInvocations(functionName, range, version);
  return (
    <SpaceBetween size="l">
      <LogTable
        title="Most expensive invocations in GB-seconds (memory assigned * billed duration)"
        result={expensive}
        columns={expensiveColumns(logGroup)}
      />
      <LogTable
        title="Failed invocations (execution errors, runtime exceptions, timeouts)"
        result={failed}
        columns={failedColumns(logGroup)}
      />
    </SpaceBetween>
  );
}
