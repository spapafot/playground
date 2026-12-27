import { NotFoundState } from '../../../components/NotFoundState';
import { agentCorePaths } from '../agentcore-paths';

export function HarnessNotFound({ id }: { id: string }) {
  return (
    <NotFoundState
      title="Harness not found"
      message={`Harness ${id} does not exist in the emulator.`}
      backHref={agentCorePaths.agents}
      backText="Go to Agents"
    />
  );
}
