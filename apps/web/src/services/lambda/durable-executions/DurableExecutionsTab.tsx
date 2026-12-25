import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { TablePreferences } from '../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { lambdaPaths } from '../lambda-paths';
import {
  ExecutionStatus,
  formatExecutionDuration,
  STATUS_FILTER_OPTIONS,
} from './durable-execution-format';
import {
  isRunning,
  useDurableExecutions,
  type DurableExecutionSummary,
} from './durable-executions-api';
import { StopExecutionModal } from './StopExecutionModal';
import { matchCountText } from '../../../utils/match-count';

const RESOURCE_LABEL = 'durable executions';
const DEFAULT_PAGE_SIZE = 10;

function columnDefinitions(
  functionName: string,
): TableProps.ColumnDefinition<DurableExecutionSummary>[] {
  return [
    {
      id: 'name',
      header: 'Name',
      cell: (item) => (
        <RouterLink href={lambdaPaths.durableExecution(functionName, item.arn)}>
          {item.name}
        </RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    { id: 'status', header: 'Status', cell: (item) => <ExecutionStatus status={item.status} /> },
    { id: 'version', header: 'Version', cell: (item) => item.version ?? EMPTY_VALUE },
    {
      id: 'startedAt',
      header: 'Start time',
      cell: (item) => formatDateTime(item.startedAt),
      sortingField: 'startedAt',
    },
    { id: 'endedAt', header: 'End time', cell: (item) => formatDateTime(item.endedAt) },
    {
      id: 'duration',
      header: 'Duration',
      cell: (item) => formatExecutionDuration(item.startedAt, item.endedAt),
    },
  ];
}

/** The executions of a durable function, newest first, with Stop for running ones. */
export function DurableExecutionsTab({ functionName }: { functionName: string }) {
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [stopping, setStopping] = useState<DurableExecutionSummary | null>(null);
  const { data, error, isPending, isFetching, refetch } = useDurableExecutions(
    functionName,
    status,
  );

  const { items, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(data ?? [], {
      filtering: {
        filteringFunction: (item, text) =>
          item.name.toLowerCase().includes(text.trim().toLowerCase()),
        empty: (
          <EmptyState
            title="No durable executions"
            description={
              status
                ? 'No executions have this status.'
                : 'Invoke the function to start a durable execution.'
            }
          />
        ),
        noMatch: <EmptyState title="No matches" description="No executions match the search." />,
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'startedAt' }, isDescending: true },
      },
      selection: { trackBy: 'arn' },
    });
  const selectedArn = collectionProps.selectedItems?.[0]?.arn;
  // From the list: the selection keeps the row as it was when it was clicked
  const selected = data?.find((execution) => execution.arn === selectedArn);

  return (
    <SpaceBetween size="m">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel={RESOURCE_LABEL}
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columnDefinitions(functionName)}
        selectionType="single"
        trackBy="arn"
        loading={isPending}
        loadingText="Loading durable executions"
        ariaLabels={{
          tableLabel: 'Durable executions',
          selectionGroupLabel: 'Execution selection',
          itemSelectionLabel: (_selection, item) => `Select ${item.name}`,
        }}
        header={
          <Header
            variant="h2"
            counter={`(${data?.length ?? 0})`}
            description="Each invocation of a durable function starts an execution that keeps its progress through steps and waits."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh durable executions"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!selected}
                  onClick={() =>
                    selected && navigate(lambdaPaths.durableExecution(functionName, selected.arn))
                  }
                >
                  View details
                </Button>
                <Button
                  disabled={!selected || !isRunning(selected.status)}
                  onClick={() => setStopping(selected ?? null)}
                >
                  Stop
                </Button>
              </SpaceBetween>
            }
          >
            Durable executions
          </Header>
        }
        filter={
          <SpaceBetween direction="horizontal" size="xs">
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find executions by name"
              filteringAriaLabel="Find executions by name"
              countText={matchCountText(filteredItemsCount)}
            />
            <Select
              inlineLabelText="Status"
              selectedOption={
                STATUS_FILTER_OPTIONS.find((option) => option.value === status) ?? null
              }
              options={STATUS_FILTER_OPTIONS}
              onChange={({ detail }) => setStatus(detail.selectedOption.value ?? '')}
            />
          </SpaceBetween>
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {stopping && (
        <StopExecutionModal
          functionName={functionName}
          execution={stopping}
          onDismiss={() => setStopping(null)}
        />
      )}
    </SpaceBetween>
  );
}
