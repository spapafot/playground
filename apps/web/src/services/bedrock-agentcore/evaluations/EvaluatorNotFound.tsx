import { NotFoundState } from '../../../components/NotFoundState';
import { evaluationPaths } from './evaluations-paths';

export function EvaluatorNotFound({ id }: { id: string }) {
  return (
    <NotFoundState
      title="Evaluator not found"
      message={`Evaluator ${id} does not exist in the emulator.`}
      backHref={evaluationPaths.tab('evaluators')}
      backText="Go to Evaluations"
    />
  );
}
