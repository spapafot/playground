import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { parseHistoryQuery } from './insights-model';
import { useQueryHistory } from './insights-queries';
import type { QuerySummary } from './insights-types';

const STATUS_TYPES: Record<string, StatusIndicatorProps.Type> = {
  Complete: 'success',
  Failed: 'error',
  Cancelled: 'stopped',
  Timeout: 'error',
  Running: 'in-progress',
  Scheduled: 'pending',
};

/** DescribeQueries names one log group at most; the query's own prefix names all of them. */
function historyLogGroups(query: QuerySummary): string {
  if (query.logGroupName) return query.logGroupName;
  const { logGroupNames } = parseHistoryQuery(query.queryString);
  return logGroupNames.length > 0 ? logGroupNames.join(', ') : EMPTY_VALUE;
}

const COLUMNS: TableProps.ColumnDefinition<QuerySummary>[] = [
  {
    id: 'query',
    header: 'Query',
    cell: (query) => (
      <span className="lc-logs-event-text lc-logs-event-message">
        {parseHistoryQuery(query.queryString).queryText}
      </span>
    ),
    isRowHeader: true,
  },
  { id: 'logGroup', header: 'Log group', cell: historyLogGroups },
  {
    id: 'status',
    header: 'Status',
    cell: (query) => (
      <StatusIndicator type={STATUS_TYPES[query.status] ?? 'info'}>{query.status}</StatusIndicator>
    ),
  },
  { id: 'created', header: 'Created', cell: (query) => formatDateTime(query.createTime) },
];

export interface LoadedQuery {
  queryText: string;
  logGroupNames: string[];
}

interface QueryHistoryModalProps {
  onDismiss: () => void;
  /** Puts the chosen query, with its log group, into the open tab. */
  onLoad: (query: LoadedQuery) => void;
}

/** "Query History" (capture 14 shows only the label): the newest queries from DescribeQueries. */
export function QueryHistoryModal({ onDismiss, onLoad }: QueryHistoryModalProps) {
  const { data: queries, error, isPending, refetch } = useQueryHistory();
  const [selectedQueries, setSelectedQueries] = useState<QuerySummary[]>([]);
  const selectedQuery = selectedQueries[0];

  return (
    <Modal
      visible
      size="max"
      header="Query history"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!selectedQuery}
              onClick={() => {
                if (!selectedQuery) return;
                onLoad(parseHistoryQuery(selectedQuery.queryString));
                onDismiss();
              }}
            >
              Open in editor
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {error ? (
        <ResourceErrorAlert error={error} resourceLabel="queries" onRetry={() => void refetch()} />
      ) : (
        <Table
          items={queries ?? []}
          trackBy="id"
          columnDefinitions={COLUMNS}
          selectionType="single"
          selectedItems={selectedQueries}
          onSelectionChange={({ detail }) => setSelectedQueries(detail.selectedItems)}
          loading={isPending}
          loadingText="Loading queries"
          variant="embedded"
          contentDensity="compact"
          ariaLabels={{
            tableLabel: 'Query history',
            selectionGroupLabel: 'Queries',
            itemSelectionLabel: (_selection, query) =>
              parseHistoryQuery(query.queryString).queryText,
          }}
          empty={<EmptyState title="No queries" description="Queries you run show up here." />}
        />
      )}
    </Modal>
  );
}
