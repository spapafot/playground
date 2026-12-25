import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { EMPTY_VALUE } from '../../../../config';
import { formatDateTime } from '../../../../utils/format';
import { HowItWorks } from '../../components/HowItWorks';
import { StatusCell } from '../../components/StatusCell';
import { useModelNames } from '../components/use-model-names';
import { formatUtcOffset, isJobStoppable, jobStatus, type ModelNames } from '../inference-format';
import { inferencePaths } from '../inference-paths';
import { useBatchInferenceJobs } from '../inference-queries';
import type { BatchInferenceJob } from '../inference-types';
import { StopJobsModal } from './StopJobsModal';
import { matchCountText } from '../../../../utils/match-count';
import { selectedRows } from '../../selected-rows';

const RESOURCE_LABEL = 'jobs';

function jobColumns(names: ModelNames): TableProps.ColumnDefinition<BatchInferenceJob>[] {
  return [
    {
      id: 'name',
      width: 260,
      header: 'Job name',
      cell: (job) => <RouterLink href={inferencePaths.batchJob(job.id)}>{job.name}</RouterLink>,
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'status',
      width: 150,
      header: 'Status',
      cell: (job) => <StatusCell status={jobStatus(job.status)} />,
      sortingField: 'status',
    },
    { id: 'model', width: 200, header: 'Model', cell: (job) => names.modelName(job.modelId) },
    {
      id: 'provider',
      width: 140,
      header: 'Provider',
      cell: (job) => names.providerOf(job.modelId) ?? EMPTY_VALUE,
    },
    {
      id: 'invocationType',
      width: 160,
      header: 'Invocation type',
      cell: (job) => job.invocationType ?? EMPTY_VALUE,
      sortingField: 'invocationType',
    },
    { id: 'output', width: 320, header: 'Output', cell: (job) => job.outputS3Uri ?? EMPTY_VALUE },
    {
      id: 'submitTime',
      width: 280,
      header: `Creation time (UTC${formatUtcOffset()})`,
      cell: (job) => formatDateTime(job.submitTime),
      sortingField: 'submitTime',
    },
  ];
}

function matchesJob(job: BatchInferenceJob, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [job.name, job.id, job.modelId, job.status ?? ''].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

/** There is no Delete: Bedrock has no operation to delete a batch inference job. */
export function BatchInferencePage() {
  const { data: jobs, error, isPending, isFetching, refetch } = useBatchInferenceJobs();
  const names = useModelNames();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [stoppingJobs, setStoppingJobs] = useState<readonly BatchInferenceJob[]>([]);
  const createButton = (
    <Button onClick={() => navigate(inferencePaths.createBatchJob)}>Create job</Button>
  );
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(jobs ?? [], {
      filtering: {
        filteringFunction: matchesJob,
        // "No batch inference models" (sic) is the console's empty state
        empty: (
          <EmptyState
            title="No batch inference models"
            description="There are currently no resources."
            action={createButton}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No jobs match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      // Newest first, as the API lists them
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'submitTime' }, isDescending: true },
      },
      selection: { trackBy: 'id', keepSelection: true },
    });
  const selected = selectedRows(jobs, collectionProps.selectedItems, (job) => job.id);
  const stoppable = selected.filter((job) => isJobStoppable(job.status));

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Batch inference" />}
          description="Run model inferences asynchronously in batches to efficiently process many requests at once. Batch inference speeds up inferences on large datasets. The job will output a JSON file in the assigned S3 location."
        >
          Batch inference
        </Header>
      }
    >
      <SpaceBetween size="l">
        <HowItWorks
          steps={[
            {
              title: 'Create a batch inference job',
              description:
                'To create a batch inference job, prepare your input data to match the required format and select the model.',
            },
            {
              title: 'Use the results',
              description:
                'Use the batch inference results stored in the output S3 bucket for your workflow or application.',
            },
          ]}
        />
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="batch inference jobs"
            onRetry={() => void refetch()}
          />
        )}
        <Table
          {...collectionProps}
          items={items}
          columnDefinitions={jobColumns(names)}
          variant="container"
          resizableColumns
          selectionType="multi"
          trackBy="id"
          loading={isPending}
          loadingText="Loading jobs"
          ariaLabels={{
            selectionGroupLabel: 'Job selection',
            allItemsSelectionLabel: () => 'Select all jobs',
            itemSelectionLabel: (_selection, job) => `Select ${job.name}`,
            tableLabel: 'Batch inference jobs',
          }}
          header={
            <Header
              counter={`(${jobs?.length ?? 0})`}
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button
                    iconName="refresh"
                    ariaLabel="Refresh jobs"
                    loading={isFetching && !isPending}
                    onClick={() => void refetch()}
                  />
                  <Button
                    disabled={stoppable.length === 0}
                    onClick={() => setStoppingJobs(stoppable)}
                  >
                    Stop job
                  </Button>
                  <Button variant="primary" onClick={() => navigate(inferencePaths.createBatchJob)}>
                    Create job
                  </Button>
                </SpaceBetween>
              }
            >
              Batch inference jobs
            </Header>
          }
          filter={
            <TextFilter
              {...filterProps}
              filteringPlaceholder="Find jobs"
              filteringAriaLabel="Find jobs"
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
        <StopJobsModal
          jobs={stoppingJobs}
          onDismiss={() => setStoppingJobs([])}
          onStopped={() => actions.setSelectedItems([])}
        />
      )}
    </ContentLayout>
  );
}
