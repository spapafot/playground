import { NotFoundState } from '../../../../components/NotFoundState';
import { runtimePaths } from '../runtime-paths';

export function AgentNotFound({ id }: { id: string }) {
  return (
    <NotFoundState
      title="Agent not found"
      message={`Agent ${id} does not exist in the emulator.`}
      backHref={runtimePaths.agents}
      backText="Go to Agents"
    />
  );
}
