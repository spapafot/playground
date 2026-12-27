import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { formatDateTime } from '../../../utils/format';
import { StatusCell } from '../identity-memory/components/StatusCell';
import { formatOptional } from '../identity-memory/identity-memory-format';
import { DeleteEvaluatorModal } from './DeleteEvaluatorModal';
import { evaluationStatus, formatEvaluatorType, isBuiltIn } from './evaluations-format';
import { evaluationPaths } from './evaluations-paths';
import { useEvaluators } from './evaluations-queries';
import type { EvaluatorSummary } from './evaluations-types';
import { EVALUATOR_LIMITATION } from './limitations';
import { deleteDisabledReason, editDisabledReason } from './evaluator-actions';

const COLUMNS: TableProps.ColumnDefinition<EvaluatorSummary>[] = [
  {
    id: 'name',
    header: 'Name',
    // The service answers "not found" for the details of a built-in evaluator
    cell: (evaluator) =>
      isBuiltIn(evaluator) ? (
        evaluator.name
      ) : (
        <RouterLink href={evaluationPaths.evaluator(evaluator.id)}>{evaluator.name}</RouterLink>
      ),
    sortingField: 'name',
    isRowHeader: true,
    width: 240,
  },
  {
    id: 'type',
    header: 'Type',
    cell: ({ type }) => formatEvaluatorType(type),
    sortingField: 'type',
    width: 140,
  },
  {
    id: 'status',
    header: 'Status',
    cell: ({ status }) => <StatusCell status={evaluationStatus(status)} />,
    sortingField: 'status',
    width: 130,
  },
  {
    id: 'description',
    header: 'Description',
    cell: ({ description }) => formatOptional(description),
    sortingField: 'description',
    width: 360,
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    cell: ({ createdAt }) => formatDateTime(createdAt),
    sortingField: 'createdAt',
    width: 220,
  },
];

export function EvaluatorsTable() {
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState<EvaluatorSummary | null>(null);

  return (
    <>
      <ResourceTable
        title="Evaluators"
        description={EVALUATOR_LIMITATION}
        variant="container"
        query={useEvaluators()}
        columnDefinitions={COLUMNS}
        getKey={({ id }) => id}
        getName={({ name }) => name}
        getSearchTexts={({ id, name, type, description }) => [
          id,
          name,
          formatEvaluatorType(type),
          description ?? '',
        ]}
        emptyTitle="No evaluators available"
        emptyDescription=""
        defaultSorting={{ columnId: 'type', isDescending: true }}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected || editDisabledReason(selected) !== undefined}
              disabledReason={selected && editDisabledReason(selected)}
              onClick={() => selected && navigate(evaluationPaths.editEvaluator(selected.id))}
            >
              Edit
            </Button>
            <Button
              disabled={!selected || deleteDisabledReason(selected) !== undefined}
              disabledReason={selected && deleteDisabledReason(selected)}
              onClick={() => selected && setDeleting(selected)}
            >
              Delete
            </Button>
            <Button variant="primary" onClick={() => navigate(evaluationPaths.createEvaluator)}>
              Create custom evaluator
            </Button>
          </SpaceBetween>
        )}
      />
      {deleting && (
        <DeleteEvaluatorModal evaluator={deleting} onDismiss={() => setDeleting(null)} />
      )}
    </>
  );
}
