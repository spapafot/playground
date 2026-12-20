import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';

import { EMPTY_VALUE } from '../../../../config';
import { cleanQueryErrorMessage, failedStatusText } from '../../logs/insights/insights-model';
import type { GraphTimeRange } from '../../time-range/graph-time-range';
import { useLogWidgetResults } from './use-log-widget-results';

/** Insights adds @ptr to every record; the console's widget table leaves it out. */
const HIDDEN_FIELDS = new Set(['@ptr']);

interface LogRow {
  record: Record<string, string>;
  key: string;
}

interface LogWidgetBodyProps {
  query: string;
  range: GraphTimeRange;
  ariaLabel: string;
}

/** A Logs Insights table widget: the query's records, one column per field. */
export function LogWidgetBody({ query, range, ariaLabel }: LogWidgetBodyProps) {
  const results = useLogWidgetResults(query, range);
  if (query.trim() === '') {
    return <Box color="text-body-secondary">This widget has no query. Edit the widget.</Box>;
  }
  if (results.isError) {
    return (
      <Alert
        type="error"
        header="The query could not run."
        action={<Button onClick={() => void results.refetch()}>Retry</Button>}
      >
        {cleanQueryErrorMessage(results.error.message)}
      </Alert>
    );
  }
  if (results.isPending) {
    return <StatusIndicator type="loading">Running query</StatusIndicator>;
  }
  const failure = failedStatusText(results.data.status);
  if (failure) {
    return <Alert type="error">{failure}</Alert>;
  }
  const fields = results.data.fields.filter((field) => !HIDDEN_FIELDS.has(field));
  return (
    <Table
      variant="borderless"
      ariaLabels={{ tableLabel: ariaLabel }}
      items={results.data.records.map((record, index): LogRow => ({
        record,
        key: `record-${index}`,
      }))}
      trackBy="key"
      loading={results.isFetching && results.isPlaceholderData}
      loadingText="Running query"
      empty={<Box color="inherit">No data found.</Box>}
      columnDefinitions={fields.map((field, index): TableProps.ColumnDefinition<LogRow> => ({
        id: field,
        header: field,
        cell: ({ record }) => record[field] ?? EMPTY_VALUE,
        isRowHeader: index === 0,
      }))}
    />
  );
}
