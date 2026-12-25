import { NotFoundState } from '../../../components/NotFoundState';
import { policyPaths } from './policy-paths';

export function PolicyNotFound({ engineId, policyId }: { engineId: string; policyId: string }) {
  return (
    <NotFoundState
      title="Policy not found"
      message={`Policy ${policyId} does not exist in the emulator.`}
      backHref={policyPaths.engine(engineId)}
      backText="Go to the policy engine"
    />
  );
}
