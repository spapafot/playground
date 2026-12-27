import { NotFoundState } from '../../../components/NotFoundState';
import { policyPaths } from './policy-paths';

export function PolicyEngineNotFound({ id }: { id: string }) {
  return (
    <NotFoundState
      title="Policy engine not found"
      message={`Policy engine ${id} does not exist in the emulator.`}
      backHref={policyPaths.list}
      backText="Go to Policy"
    />
  );
}
