import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { formatDateTime } from '../../../../utils/format';
import { OutputModelLink } from '../components/OutputModelLink';
import { StatusCell } from '../../components/StatusCell';
import { useBaseModels } from '../components/use-base-models';
import {
  type BaseModelLookup,
  formatCustomizationType,
  formatUtcOffset,
  isJobStoppable,
  jobStatus,
} from '../customization-format';
import { customizationPaths } from '../customization-paths';
import { useCustomizationJobs } from '../customization-queries';
import type { CustomizationJobSummary } from '../customization-types';
import { StopCustomizationJobModal } from './StopCustomizationJobModal';
import { matchCountText } from '../../../../utils/match-count';

function jobColumns(
  baseModels: BaseModelLookup,
): TableProps.ColumnDefinition<CustomizationJobSummary>[] {
  return [
    {
      id: 'name',
      width: 240,
      header: 'Job name',
      cell: (job) => <RouterLink href={customizationPaths.job(job.arn)}>{job.name}</RouterLink>,
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'status',
      width: 140,
      header: 'Status',
      cell: (job) => <StatusCell status={jobStatus(job.status)} />,
      sortingField: 'status',
    },
    { id: 'source', header: 'Source', cell: (job) => baseModels.name(job.baseModelId) },
    {
      id: 'type',
      width: 130,
      header: 'Job type',
      cell: (job) => formatCustomizationType(job.customizationType),
      sortingField: 'customizationType',
    },
    {
      id: 'customModel',
      width: 240,
      header: 'Custom model name',
      cell: (job) => <OutputModelLink job={job} />,
      sortingField: 'customModelName',
    },
    {
      id: 'creationTime',
      width: 280,
      header: `Creation time (UTC${formatUtcOffset()})`,
      cell: (job) => formatDateTime(job.creationTime),
      sortingField: 'creationTime',
    },
  ];
}

function matchesJob(job: CustomizationJobSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [job.name, job.arn, job.customModelName ?? '', job.status ?? ''].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

/** The Jobs tab. There is no delete: Bedrock has no operation to delete a customization job. */
export function CustomizationJobsTable() {
  const navigate = useNavigate();
  const { data: jobs, error, isPending, isFetching, refetch } = useCustomizationJobs();
  const baseModels = useBaseModels();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [stopping, setStopping] = useState<CustomizationJobSummary | null>(null);

  function openFineTuningForm(): void {
    navigate(customizationPaths.createFineTuningJob);
  }

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(jobs ?? [], {
      filtering: {
        filteringFunction: matchesJob,
        empty: (
          <EmptyState
            title="No jobs"
            description="There are currently no resources."
            action={<Button onClick={openFineTuningForm}>Fine-tune model</Button>}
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
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'creationTime' }, isDescending: true },
      },
      selection: { trackBy: 'arn', keepSelection: true },
    });
  const [selected] = collectionProps.selectedItems ?? [];
  // The selection keeps the row as it was selected; read its current status from the list
  const selectedJob = jobs?.find((job) => job.arn === selected?.arn) ?? null;

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="customization jobs"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={jobColumns(baseModels)}
        variant="container"
        resizableColumns
        selectionType="single"
        trackBy="arn"
        loading={isPending}
        loadingText="Loading jobs"
        ariaLabels={{
          selectionGroupLabel: 'Job selection',
          itemSelectionLabel: (_selection, job) => `Select ${job.name}`,
          tableLabel: 'Customization jobs',
        }}
        header={
          <Header
            counter={`(${jobs?.length ?? 0})`}
            description="Training jobs are initiated when you begin customizing a model."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh jobs"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button
                  disabled={!selectedJob || !isJobStoppable(selectedJob.status)}
                  onClick={() => setStopping(selectedJob)}
                >
                  Stop job
                </Button>
                <Button variant="primary" onClick={openFineTuningForm}>
                  Fine-tune model
                </Button>
              </SpaceBetween>
            }
          >
            Jobs
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find job"
            filteringAriaLabel="Find job"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="jobs"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {stopping && <StopCustomizationJobModal job={stopping} onDismiss={() => setStopping(null)} />}
    </SpaceBetween>
  );
}
