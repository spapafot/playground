import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { useDeleteEvaluator } from './evaluations-queries';
import type { EvaluatorSummary } from './evaluations-types';

interface DeleteEvaluatorModalProps {
  evaluator: Pick<EvaluatorSummary, 'id' | 'name' | 'isLocked'>;
  onDismiss: () => void;
  onDeleted?: () => void;
}

export function DeleteEvaluatorModal({
  evaluator,
  onDismiss,
  onDeleted,
}: DeleteEvaluatorModalProps) {
  return (
    <DeleteResourceModal
      resourceType="evaluator"
      name={evaluator.name}
      deletion={useDeleteEvaluator()}
      variables={evaluator.id}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      {evaluator.isLocked && 'An enabled evaluation configuration uses it.'}
    </DeleteResourceModal>
  );
}
