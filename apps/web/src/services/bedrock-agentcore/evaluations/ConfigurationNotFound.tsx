import { NotFoundState } from '../../../components/NotFoundState';
import { evaluationPaths } from './evaluations-paths';

export function ConfigurationNotFound({ id }: { id: string }) {
  return (
    <NotFoundState
      title="Evaluation configuration not found"
      message={`Evaluation configuration ${id} does not exist in the emulator.`}
      backHref={evaluationPaths.tab('evaluation-configurations')}
      backText="Go to Evaluations"
    />
  );
}
