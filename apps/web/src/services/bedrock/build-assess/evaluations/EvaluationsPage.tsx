import { useCollection } from '@cloudscape-design/collection-hooks';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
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
import type { EvaluationJobSummary } from '../build-assess-types';
import { StatusCell } from '../../components/StatusCell';
import { useModelName } from '../../components/use-model-name';
import { CreateEvaluationMenu } from './CreateEvaluationMenu';
import { DeleteEvaluationJobsModal } from './DeleteEvaluationJobsModal';
import { StopEvaluationJobsModal } from './StopEvaluationJobsModal';
import { matchCountText } from '../../../../utils/match-count';
import { selectedRows } from '../../selected-rows';

const RESOURCE_LABEL = 'evaluations';

function jobColumns(
  modelName: (modelIdentifier: string) => string,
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
      cell: (job) =>
        job.modelIdentifiers.length > 0
          ? job.modelIdentifiers.map(modelName).join(', ')
          : EMPTY_VALUE,
    },
    {
      id: 'evaluationType',
      width: 220,
      header: 'Evaluation type',
      cell: (job) => formatEvaluationType(job),
    },
  ];
}

function matchesJob(job: EvaluationJobSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [job.name, job.id, job.status ?? '', ...job.modelIdentifiers].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

/**
 * The console's Models tab: the RAG tab, Compare and the human evaluations are left out (see
 * docs/screens/bedrock-evaluations.md).
 */
export function EvaluationsPage() {
  const {
    data: jobs,
    error,
    isPending,
    isFetching,
    refetch,
  } = useEvaluationJobs('ModelEvaluation');
  const modelName = useModelName();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialogs are done
  const [stoppingJobs, setStoppingJobs] = useState<readonly EvaluationJobSummary[]>([]);
  const [deletingJobs, setDeletingJobs] = useState<readonly EvaluationJobSummary[]>([]);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(jobs ?? [], {
      filtering: {
        filteringFunction: matchesJob,
        empty: (
          <EmptyState title="No model evaluations" description="No model evaluations to display" />
        ),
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
  const canStop =
    selected.length > 0 && selected.every((job) => isEvaluationJobStoppable(job.status));
  const canDelete =
    selected.length > 0 && selected.every((job) => isEvaluationJobDeletable(job.status));

  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Evaluations" />}>
          Evaluations
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Header
          variant="h2"
          info={<InfoLink topic="Model evaluation" />}
          description="Create and review model evaluation jobs"
        >
          Model evaluation
        </Header>
        <ExpandableSection variant="container" headerText="How it works" defaultExpanded>
          <SpaceBetween size="xs">
            <Box variant="h3">Automatic</Box>
            <Box>The automatic approach offers 2 options for evaluation:</Box>
            <ul>
              <li>
                <b>Programmatic</b>: Evaluate performances using just the model and metrics you
                select.
              </li>
              <li>
                <b>LLM as a judge</b>: A pre-trained model evaluates your model&apos;s responses
                using metrics you&apos;ve selected.
              </li>
            </ul>
            <Box>
              <CreateEvaluationMenu variant="normal" />
            </Box>
          </SpaceBetween>
        </ExpandableSection>
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="model evaluations"
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={jobColumns(modelName)}
          variant="container"
          resizableColumns
          selectionType="multi"
          trackBy="arn"
          loading={isPending}
          loadingText="Loading model evaluations"
          ariaLabels={{
            selectionGroupLabel: 'Evaluation selection',
            allItemsSelectionLabel: () => 'Select all evaluations',
            itemSelectionLabel: (_selection, job) => `Select ${job.name}`,
            tableLabel: 'Model evaluations',
          }}
          header={
            <Header
              description="Assess the performance or effectiveness of your model."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh model evaluations"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <Button disabled={!canStop} onClick={() => setStoppingJobs(selected)}>
                    Stop
                  </Button>
                  <Button disabled={!canDelete} onClick={() => setDeletingJobs(selected)}>
                    Delete
                  </Button>
                  <CreateEvaluationMenu variant="primary" />
                </SpaceBetween>
              }
            >
              Model evaluations
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find evaluation"
              filteringAriaLabel="Find evaluation"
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
      </SpaceBetween>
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
    </ContentLayout>
  );
}
