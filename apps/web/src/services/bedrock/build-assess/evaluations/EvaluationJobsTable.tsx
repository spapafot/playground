import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { type ReactNode, useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import {
  evaluationStatus,
  formatEvaluationType,
  formatGmtDateTime,
  isEvaluationJobDeletable,
  isEvaluationJobStoppable,
} from '../build-assess-format';
import { buildAssessPaths } from '../build-assess-paths';
import { useEvaluationJobs } from '../build-assess-queries';
import type { EvaluationApplicationType, EvaluationJobSummary } from '../build-assess-types';
import { StatusCell } from '../../components/StatusCell';
import { DeleteEvaluationJobsModal } from './DeleteEvaluationJobsModal';
import { StopEvaluationJobsModal } from './StopEvaluationJobsModal';
import { matchCountText } from '../../../../utils/match-count';
import { selectedRows } from '../../selected-rows';

const RESOURCE_LABEL = 'evaluations';
const COMPARED_JOB_COUNT = 2;

function jobColumns(
  describeSource: (job: EvaluationJobSummary) => string,
): TableProps.ColumnDefinition<EvaluationJobSummary>[] {
  return [
    {
      id: 'name',
      width: 280,
      header: 'Evaluation name',
      cell: (job) => (
        <RouterLink href={buildAssessPaths.evaluation(job.arn)}>{job.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'createdAt',
      width: 280,
      header: 'Creation time (GMT)',
      cell: (job) => formatGmtDateTime(job.createdAt),
      sortingField: 'createdAt',
    },
    {
      id: 'status',
      width: 150,
      header: 'Status',
      cell: (job) => <StatusCell status={evaluationStatus(job.status)} />,
      sortingField: 'status',
    },
    {
      id: 'inferenceSource',
      width: 220,
      header: 'Inference source',
      cell: (job) => describeSource(job) || EMPTY_VALUE,
    },
    {
      id: 'evaluationType',
      width: 220,
      header: 'Evaluation type',
      cell: (job) => formatEvaluationType(job),
    },
  ];
}

function matchesJob(job: EvaluationJobSummary, source: string, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [
    job.name,
    job.id,
    job.status ?? '',
    source,
    ...job.modelIdentifiers,
    ...job.knowledgeBaseIds,
  ].some((field) => field.toLowerCase().includes(searchText));
}

interface EvaluationJobsTableProps {
  applicationType: EvaluationApplicationType;
  /** "Model evaluations" or "RAG evaluations". */
  title: string;
  description: string;
  filterLabel: string;
  createControl: ReactNode;
  /** Shows "Compare" for two completed jobs. */
  onCompare?: (jobs: readonly EvaluationJobSummary[]) => void;
  /** What a job evaluates, by name. */
  describeSource: (job: EvaluationJobSummary) => string;
}

/** The jobs of one tab with "Stop" and "Delete". */
export function EvaluationJobsTable({
  applicationType,
  title,
  description,
  filterLabel,
  createControl,
  onCompare,
  describeSource,
}: EvaluationJobsTableProps) {
  const { data: jobs, error, isPending, isFetching, refetch } = useEvaluationJobs(applicationType);
  // "model evaluations" inside a sentence
  const label = title.replace(/^Model/, 'model');
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialogs are done
  const [stoppingJobs, setStoppingJobs] = useState<readonly EvaluationJobSummary[]>([]);
  const [deletingJobs, setDeletingJobs] = useState<readonly EvaluationJobSummary[]>([]);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(jobs ?? [], {
      filtering: {
        filteringFunction: (job, text) => matchesJob(job, describeSource(job), text),
        empty: <EmptyState title={`No ${label}`} description={`No ${label} to display`} />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="No evaluations match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'createdAt' }, isDescending: true },
      },
      selection: { trackBy: 'arn', keepSelection: true },
    });
  const selected = selectedRows(jobs, collectionProps.selectedItems, (job) => job.arn);
  const canCompare =
    selected.length === COMPARED_JOB_COUNT &&
    selected.every(({ status }) => status === 'Completed');
  const canStop =
    selected.length > 0 && selected.every((job) => isEvaluationJobStoppable(job.status));
  const canDelete =
    selected.length > 0 && selected.every((job) => isEvaluationJobDeletable(job.status));

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert error={error} resourceLabel={label} onRetry={() => void refetch()} />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={jobColumns(describeSource)}
        variant="container"
        resizableColumns
        selectionType="multi"
        trackBy="arn"
        loading={isPending}
        loadingText={`Loading ${label}`}
        ariaLabels={{
          selectionGroupLabel: 'Evaluation selection',
          allItemsSelectionLabel: () => 'Select all evaluations',
          itemSelectionLabel: (_selection, job) => `Select ${job.name}`,
          tableLabel: title,
        }}
        header={
          <Header
            description={description}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel={`Refresh ${label}`}
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                {onCompare && (
                  <Button disabled={!canCompare} onClick={() => onCompare(selected)}>
                    Compare
                  </Button>
                )}
                <Button disabled={!canStop} onClick={() => setStoppingJobs(selected)}>
                  Stop
                </Button>
                <Button disabled={!canDelete} onClick={() => setDeletingJobs(selected)}>
                  Delete
                </Button>
                {createControl}
              </SpaceBetween>
            }
          >
            {title}
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder={filterLabel}
            filteringAriaLabel={filterLabel}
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
            resourceLabel={RESOURCE_LABEL}
            onPageSizeChange={setPageSize}
          />
        }
      />
      {stoppingJobs.length > 0 && (
        <StopEvaluationJobsModal
          jobs={stoppingJobs}
          onDismiss={() => setStoppingJobs([])}
          onStopped={() => actions.setSelectedItems([])}
        />
      )}
      {deletingJobs.length > 0 && (
        <DeleteEvaluationJobsModal
          jobs={deletingJobs}
          onDismiss={() => setDeletingJobs([])}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
