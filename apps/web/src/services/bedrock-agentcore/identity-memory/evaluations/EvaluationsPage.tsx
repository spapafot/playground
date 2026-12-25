import { useCollection } from '@cloudscape-design/collection-hooks';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Pagination from '@cloudscape-design/components/pagination';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import TextFilter from '@cloudscape-design/components/text-filter';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { EmptyState } from '../../../../components/EmptyState';
import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { DEFAULT_PAGE_SIZE, TablePreferences } from '../../../../components/TablePreferences';
import { formatDateTime } from '../../../../utils/format';
import { currentSelection } from '../../components/current-selection';
import { readTab } from '../../components/tab-param';
import {
  EVALUATION_TAB_IDS,
  evaluationPaths,
  type EvaluationTabId,
} from '../../evaluations/evaluations-paths';
import { ConfigurationsTable } from '../../evaluations/ConfigurationsTable';
import { EvaluatorsTable } from '../../evaluations/EvaluatorsTable';
import { DeleteResourcesModal } from '../components/DeleteResourcesModal';
import { HowItWorks } from '../components/HowItWorks';
import { StatusCell } from '../components/StatusCell';
import {
  batchEvaluationStatus,
  formatList,
  formatOptional,
  formatUtcOffset,
} from '../identity-memory-format';
import { identityMemoryPaths } from '../identity-memory-paths';
import { useBatchEvaluations, useDeleteBatchEvaluations } from '../identity-memory-queries';
import type { BatchEvaluation } from '../identity-memory-types';
import { matchCountText } from '../../../../utils/match-count';

const CREATE_LABEL = 'Create batch evaluation';

function columns(): TableProps.ColumnDefinition<BatchEvaluation>[] {
  const offset = formatUtcOffset();
  return [
    {
      id: 'name',
      header: 'Name',
      cell: (evaluation) => (
        <RouterLink href={identityMemoryPaths.batchEvaluation(evaluation.id)}>
          {evaluation.name}
        </RouterLink>
      ),
      sortingField: 'name',
      isRowHeader: true,
    },
    {
      id: 'description',
      header: 'Description',
      cell: (evaluation) => formatOptional(evaluation.description),
      sortingField: 'description',
    },
    {
      id: 'evaluators',
      header: 'Evaluators',
      cell: (evaluation) => formatList(evaluation.evaluatorIds),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (evaluation) => <StatusCell status={batchEvaluationStatus(evaluation.status)} />,
      sortingField: 'status',
    },
    {
      id: 'createdAt',
      header: `Creation time (UTC${offset})`,
      cell: (evaluation) => formatDateTime(evaluation.createdAt),
      sortingField: 'createdAt',
    },
    {
      id: 'updatedAt',
      header: `Updated time (UTC${offset})`,
      cell: (evaluation) => formatDateTime(evaluation.updatedAt),
      sortingField: 'updatedAt',
    },
  ];
}

function matchesEvaluation(evaluation: BatchEvaluation, filteringText: string): boolean {
  const searchText = filteringText.trim().toLowerCase();
  return [
    evaluation.name,
    evaluation.id,
    evaluation.description ?? '',
    evaluation.status ?? '',
    ...evaluation.evaluatorIds,
  ].some((field) => field.toLowerCase().includes(searchText));
}

function BatchEvaluationsTable() {
  const navigate = useNavigate();
  const { data: evaluations, error, isPending, isFetching, refetch } = useBatchEvaluations();
  const deleteEvaluations = useDeleteBatchEvaluations();
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [deleting, setDeleting] = useState<readonly BatchEvaluation[] | null>(null);

  const { items, actions, collectionProps, filterProps, filteredItemsCount, paginationProps } =
    useCollection(evaluations ?? [], {
      filtering: {
        filteringFunction: matchesEvaluation,
        empty: <EmptyState title="No batch evaluations available" description="" />,
        noMatch: (
          <EmptyState
            title="No matches"
            description="No batch evaluation matches the filter."
            action={<Button onClick={() => actions.setFiltering('')}>Clear filter</Button>}
          />
        ),
      },
      sorting: {
        defaultState: { sortingColumn: { sortingField: 'createdAt' }, isDescending: true },
      },
      pagination: { pageSize },
      selection: { trackBy: 'id', keepSelection: true },
    });
  const selected = currentSelection(evaluations, collectionProps.selectedItems, ({ id }) => id);

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="batch evaluations"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        {...collectionProps}
        items={items}
        columnDefinitions={columns()}
        variant="container"
        resizableColumns
        selectionType="multi"
        trackBy="id"
        loading={isPending}
        loadingText="Loading batch evaluations"
        ariaLabels={{
          selectionGroupLabel: 'Batch evaluation selection',
          allItemsSelectionLabel: () => 'Select all batch evaluations',
          itemSelectionLabel: (_selection, evaluation) => `Select ${evaluation.name}`,
          tableLabel: 'Batch evaluation',
        }}
        header={
          <Header
            counter={`(${evaluations?.length ?? 0})`}
            info={<InfoLink topic="Batch evaluation" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh batch evaluations"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button disabled={selected.length === 0} onClick={() => setDeleting(selected)}>
                  Delete
                </Button>
                <Button
                  variant="primary"
                  onClick={() => navigate(identityMemoryPaths.createBatchEvaluation)}
                >
                  {CREATE_LABEL}
                </Button>
              </SpaceBetween>
            }
          >
            Batch evaluation
          </Header>
        }
        filter={
          <TextFilter
            {...filterProps}
            filteringPlaceholder="Find batch evaluation"
            filteringAriaLabel="Find batch evaluation"
            countText={matchCountText(filteredItemsCount)}
          />
        }
        pagination={<Pagination {...paginationProps} />}
        preferences={
          <TablePreferences
            pageSize={pageSize}
            resourceLabel="batch evaluations"
            onPageSizeChange={setPageSize}
          />
        }
      />
      {deleting && (
        <DeleteResourcesModal
          resources={deleting.map((evaluation) => ({ key: evaluation.id, name: evaluation.name }))}
          labels={['batch evaluation', 'batch evaluations']}
          title="Batch evaluation"
          isDeleting={deleteEvaluations.isPending}
          deleteResources={(ids) => deleteEvaluations.mutateAsync(ids)}
          onDismiss={() => setDeleting(null)}
          onDeleted={() => actions.setSelectedItems([])}
        />
      )}
    </SpaceBetween>
  );
}

/** Compare is left out: the batch evaluations of the emulator have no results. */
export function EvaluationsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  return (
    <ContentLayout header={<Header variant="h1">Evaluations</Header>}>
      <SpaceBetween size="l">
        <HowItWorks
          columns={3}
          steps={[
            {
              title: 'Create a batch evaluation',
              description:
                'Create a batch evaluation to assess built-in or custom evaluator scores for agent traces. Compare results to assess performance over variations.',
              action: (
                <div>
                  <Button onClick={() => navigate(identityMemoryPaths.createBatchEvaluation)}>
                    {CREATE_LABEL}
                  </Button>
                </div>
              ),
            },
            {
              title: 'Create an evaluation configuration',
              description:
                'Evaluation configurations associate agents to evaluators to monitor performance.',
              action: (
                <div>
                  <Button onClick={() => navigate(evaluationPaths.createConfiguration)}>
                    Create evaluation configuration
                  </Button>
                </div>
              ),
            },
          ]}
        />
        <Tabs
          ariaLabel="Evaluations"
          activeTabId={readTab(searchParams, EVALUATION_TAB_IDS)}
          onChange={({ detail }) =>
            navigate(evaluationPaths.tab(detail.activeTabId as EvaluationTabId), { replace: true })
          }
          tabs={[
            {
              id: 'batch-evaluation',
              label: 'Batch evaluation',
              content: <BatchEvaluationsTable />,
            },
            {
              id: 'evaluation-configurations',
              label: 'Evaluation configurations',
              content: <ConfigurationsTable />,
            },
            { id: 'evaluators', label: 'Custom evaluators', content: <EvaluatorsTable /> },
          ]}
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
