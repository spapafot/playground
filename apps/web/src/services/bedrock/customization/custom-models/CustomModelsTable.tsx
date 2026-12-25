import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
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
import { formatDateTime } from '../../../../utils/format';
import { matchCountText } from '../../../../utils/match-count';
import { StatusCell } from '../../components/StatusCell';
import { selectedRows } from '../../selected-rows';
import { useBaseModels } from '../components/use-base-models';
import {
  type BaseModelLookup,
  copyJobStatus,
  formatCustomizationType,
  formatUtcOffset,
  isJobStoppable,
  jobStatus,
  modelStatus,
} from '../customization-format';
import { customizationPaths } from '../customization-paths';
import { useCustomModelRows } from '../customization-queries';
import type { CustomizationJobSummary, CustomModelSummary } from '../customization-types';
import { CopyCustomModelModal } from './CopyCustomModelModal';
import { CreateModelMenu } from './CreateModelMenu';
import type { CustomModelRow } from './custom-model-rows';
import { DeleteCustomModelModal } from './DeleteCustomModelModal';
import { StopCustomizationJobModal } from './StopCustomizationJobModal';

function rowType({ model, job, copyJob }: CustomModelRow): string {
  if (copyJob || model?.copiedFromArn) return 'Copy';
  return formatCustomizationType(job?.customizationType ?? model?.customizationType ?? null);
}

function rowJobStatus({ job, copyJob }: CustomModelRow) {
  return copyJob ? copyJobStatus(copyJob.status) : jobStatus(job?.status ?? null);
}

function rowColumns(baseModels: BaseModelLookup): TableProps.ColumnDefinition<CustomModelRow>[] {
  return [
    {
      id: 'modelName',
      width: 240,
      header: 'Custom model name',
      cell: ({ model, modelName }) =>
        model ? (
          <RouterLink href={customizationPaths.model(model.arn)}>{modelName}</RouterLink>
        ) : (
          modelName || EMPTY_VALUE
        ),
      sortingField: 'modelName',
      isRowHeader: true,
    },
    {
      id: 'modelStatus',
      width: 150,
      header: 'Model Status',
      cell: ({ model }) => <StatusCell status={modelStatus(model?.status ?? null)} />,
    },
    {
      id: 'jobName',
      width: 220,
      header: 'Job name',
      cell: ({ job }) =>
        job ? (
          <RouterLink href={customizationPaths.job(job.arn)}>{job.name}</RouterLink>
        ) : (
          EMPTY_VALUE
        ),
    },
    {
      id: 'jobStatus',
      width: 150,
      header: 'Job status',
      cell: (row) => <StatusCell status={rowJobStatus(row)} />,
    },
    {
      id: 'creationTime',
      width: 280,
      header: `Creation time (UTC${formatUtcOffset()})`,
      cell: ({ creationTime }) => formatDateTime(creationTime),
      sortingField: 'creationTime',
    },
    {
      id: 'baseModel',
      width: 180,
      header: 'Customized model',
      cell: ({ baseModelId }) => baseModels.name(baseModelId),
    },
    { id: 'type', width: 180, header: 'Type', cell: rowType },
  ];
}

function matchesRow(row: CustomModelRow, baseModelName: string, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [row.modelName, row.model?.arn ?? '', row.job?.name ?? '', baseModelName, rowType(row)]
    .join('\n')
    .toLowerCase()
    .includes(searchText);
}

/**
 * The console's one table of models and their jobs. "Setup inference", "Inference set up" and
 * "Share status" are left out, see docs/screens/bedrock-customization.md.
 */
export function CustomModelsTable() {
  const { data: rows, error, isPending, isFetching, refetch } = useCustomModelRows();
  const baseModels = useBaseModels();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Kept apart from the selection, which a refresh can change while a dialog is open
  const [stopping, setStopping] = useState<CustomizationJobSummary | null>(null);
  const [copying, setCopying] = useState<CustomModelSummary | null>(null);
  const [deleting, setDeleting] = useState<CustomModelSummary | null>(null);
  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(rows ?? [], {
      filtering: {
        filteringFunction: (row, text) => matchesRow(row, baseModels.name(row.baseModelId), text),
        empty: (
          <EmptyState
            title="No models"
            description="Create your first model to get started."
            action={<CreateModelMenu variant="normal" />}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No models match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'creationTime' }, isDescending: true },
      },
      selection: { trackBy: 'id' },
    });
  const [selected] = selectedRows(rows, collectionProps.selectedItems, ({ id }) => id);
  const selectedModel = selected?.model ?? null;
  const stoppableJob = selected?.job && isJobStoppable(selected.job.status) ? selected.job : null;
  // Bedrock copies only a model that is ready
  const canCopy = selectedModel?.status === 'Active';

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="custom models"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={rowColumns(baseModels)}
        variant="container"
        resizableColumns
        selectionType="single"
        trackBy="id"
        loading={isPending}
        loadingText="Loading models"
        ariaLabels={{
          selectionGroupLabel: 'Custom model selection',
          itemSelectionLabel: (_selection, { modelName }) => `Select ${modelName}`,
          tableLabel: 'Custom models',
        }}
        header={
          <Header
            counter={`(${rows?.length ?? 0})`}
            info={<InfoLink topic="Custom models table" />}
            description="View all your custom models together in one unified table. Each model shows its training job."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh models"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button disabled={!stoppableJob} onClick={() => setStopping(stoppableJob)}>
                  Stop Job
                </Button>
                <ButtonDropdown
                  items={[
                    { id: 'copy', text: 'Copy', disabled: !canCopy },
                    { id: 'delete', text: 'Delete', disabled: !selectedModel },
                  ]}
                  onItemClick={({ detail }) =>
                    detail.id === 'copy' ? setCopying(selectedModel) : setDeleting(selectedModel)
                  }
                >
                  Actions
                </ButtonDropdown>
                <CreateModelMenu variant="primary" />
              </SpaceBetween>
            }
          >
            Models
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find model"
            filteringAriaLabel="Find model"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="models"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {stopping && <StopCustomizationJobModal job={stopping} onDismiss={() => setStopping(null)} />}
      {copying && <CopyCustomModelModal model={copying} onDismiss={() => setCopying(null)} />}
      {deleting && <DeleteCustomModelModal model={deleting} onDismiss={() => setDeleting(null)} />}
    </SpaceBetween>
  );
}
