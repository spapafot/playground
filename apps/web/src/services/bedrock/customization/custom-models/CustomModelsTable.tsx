import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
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
import { StatusCell } from '../../components/StatusCell';
import { useBaseModels } from '../components/use-base-models';
import {
  type BaseModelLookup,
  formatCustomizationType,
  formatUtcOffset,
  modelStatus,
} from '../customization-format';
import { customizationPaths } from '../customization-paths';
import { useCustomModels } from '../customization-queries';
import type { CustomModelSummary } from '../customization-types';
import { DeleteCustomModelModal } from './DeleteCustomModelModal';
import { matchCountText } from '../../../../utils/match-count';
import { selectedRows } from '../../selected-rows';

const FINE_TUNE_LABEL = 'Fine-tune model';

function modelColumns(
  baseModels: BaseModelLookup,
): TableProps.ColumnDefinition<CustomModelSummary>[] {
  return [
    {
      id: 'name',
      width: 240,
      header: 'Custom model name',
      cell: (model) => (
        <RouterLink href={customizationPaths.model(model.arn)}>{model.name}</RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'status',
      width: 150,
      header: 'Model Status',
      cell: (model) => <StatusCell status={modelStatus(model.status)} />,
      sortingField: 'status',
    },
    {
      id: 'baseModel',
      width: 180,
      header: 'Customized model',
      cell: (model) => baseModels.name(model.baseModelId),
    },
    {
      id: 'type',
      width: 130,
      header: 'Type',
      cell: (model) => formatCustomizationType(model.customizationType),
      sortingField: 'customizationType',
    },
    { id: 'provider', header: 'Provider', cell: (model) => baseModels.provider(model.baseModelId) },
    {
      id: 'creationTime',
      width: 280,
      header: `Creation time (UTC${formatUtcOffset()})`,
      cell: (model) => formatDateTime(model.creationTime),
      sortingField: 'creationTime',
    },
  ];
}

function matchesModel(model: CustomModelSummary, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [model.name, model.arn, model.baseModelId ?? '', model.status ?? ''].some((field) =>
    field.toLowerCase().includes(searchText),
  );
}

/**
 * The Models tab. "Setup inference" (Provisioned Throughput or a deployment) is left out, see
 * docs/screens/bedrock-customization.md; "Fine-tune model" takes its place, before "Actions" as in
 * the console.
 */
export function CustomModelsTable() {
  const navigate = useNavigate();
  const { data: models, error, isPending, isFetching, refetch } = useCustomModels();
  const baseModels = useBaseModels();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deleting, setDeleting] = useState<CustomModelSummary | null>(null);

  function openFineTuningForm(): void {
    navigate(customizationPaths.createFineTuningJob);
  }

  const { items, actions, collectionProps, filterProps, paginationProps, filteredItemsCount } =
    useCollection(models ?? [], {
      filtering: {
        filteringFunction: matchesModel,
        empty: (
          <EmptyState
            title="No custom models"
            description="There are currently no resources."
            action={<Button onClick={openFineTuningForm}>{FINE_TUNE_LABEL}</Button>}
          />
        ),
        noMatch: (
          <EmptyState
            title="No matches"
            description="No custom models match the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      pagination: { pageSize },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'creationTime' }, isDescending: true },
      },
      selection: { trackBy: 'arn' },
    });
  const [selected] = selectedRows(models, collectionProps.selectedItems, (model) => model.arn);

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
        columnDefinitions={modelColumns(baseModels)}
        variant="container"
        resizableColumns
        selectionType="single"
        trackBy="arn"
        loading={isPending}
        loadingText="Loading custom models"
        ariaLabels={{
          selectionGroupLabel: 'Custom model selection',
          itemSelectionLabel: (_selection, model) => `Select ${model.name}`,
          tableLabel: 'Custom models',
        }}
        header={
          <Header
            counter={`(${models?.length ?? 0})`}
            description="Models that you have customized and have had their jobs successfully completed will appear here."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh custom models"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button variant="primary" onClick={openFineTuningForm}>
                  {FINE_TUNE_LABEL}
                </Button>
                <ButtonDropdown
                  items={[{ id: 'delete', text: 'Delete', disabled: !selected }]}
                  onItemClick={({ detail }) => {
                    if (detail.id === 'delete' && selected) setDeleting(selected);
                  }}
                >
                  Actions
                </ButtonDropdown>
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
      {deleting && (
        <DeleteCustomModelModal
          model={deleting}
          onDismiss={() => setDeleting(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}
