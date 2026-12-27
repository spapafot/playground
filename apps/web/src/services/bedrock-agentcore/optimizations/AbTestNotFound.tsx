import { NotFoundState } from '../../../components/NotFoundState';
import { agentCorePaths } from '../agentcore-paths';

export function AbTestNotFound({ id }: { id: string }) {
  return (
    <NotFoundState
      title="A/B test not found"
      message={`A/B test ${id} does not exist in the emulator.`}
      backHref={agentCorePaths.optimizations}
      backText="Go to Optimizations"
    />
  );
}
