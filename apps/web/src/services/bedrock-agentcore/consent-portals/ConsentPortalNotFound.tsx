import { NotFoundState } from '../../../components/NotFoundState';
import { agentCorePaths } from '../agentcore-paths';

export function ConsentPortalNotFound({ id }: { id: string }) {
  return (
    <NotFoundState
      title="Consent portal not found"
      message={`Consent portal ${id} does not exist in the emulator.`}
      backHref={agentCorePaths.outboundAuth}
      backText="Go to Outbound Auth"
    />
  );
}
