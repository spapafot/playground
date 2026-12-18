import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { MetricTimeRangeId } from '../../../components/metric-time-range';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useExpensiveInvocations, useFailedInvocations } from '../lambda-queries';
import type { ExpensiveInvocation, FailedInvocation } from '../lambda-types';

type Numbered<Item> = Item & { index: number };

const EXPENSIVE_COLUMNS: TableProps.ColumnDefinition<Numbered<ExpensiveInvocation>>[] = [
  { id: 'index', header: '#', cell: (item) => item.index },
  { id: 'timestamp', header: 'Timestamp', cell: (item) => item.timestamp ?? EMPTY_VALUE },
  { id: 'requestId', header: 'RequestId', cell: (item) => item.requestId },
  { id: 'logStream', header: 'LogStream', cell: (item) => item.logStreamName ?? EMPTY_VALUE },
  { id: 'billedDuration', header: 'BilledDurationInMS', cell: (item) => item.billedDurationMs },
  { id: 'memorySet', header: 'MemorySetInMB', cell: (item) => item.memorySizeMb },
  {
    id: 'gbSeconds',
    header: 'BilledDurationInGBSeconds',
    cell: (item) => item.billedGbSeconds,
  },
];

const FAILED_COLUMNS: TableProps.ColumnDefinition<Numbered<FailedInvocation>>[] = [
  { id: 'index', header: '#', cell: (item) => item.index },
  { id: 'timestamp', header: 'Timestamp', cell: (item) => item.timestamp ?? EMPTY_VALUE },
  { id: 'requestId', header: 'RequestId', cell: (item) => item.requestId ?? EMPTY_VALUE },
  { id: 'logStream', header: 'LogStream', cell: (item) => item.logStreamName ?? EMPTY_VALUE },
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
  range: MetricTimeRangeId;
  version?: string;
}

/** The two Logs Insights tables under "Recent invocations", for the dashboard's time range. */
export function InsightsLogTables({ functionName, range, version }: LogTablesProps) {
  const expensive = useExpensiveInvocations(functionName, range, version);
  const failed = useFailedInvocations(functionName, range, version);
  return (
    <>
      <LogTable
        title="Most expensive invocations in GB-seconds (memory assigned * billed duration)"
        result={expensive}
        columns={EXPENSIVE_COLUMNS}
      />
      <LogTable
        title="Failed invocations (execution errors, runtime exceptions, timeouts)"
        result={failed}
        columns={FAILED_COLUMNS}
      />
    </>
  );
}
