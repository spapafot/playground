import { NotFoundState } from '../../../components/NotFoundState';
import { capacityPaths } from './capacity-paths';

export function CapacityProviderNotFound({ id }: { id: string }) {
  return (
    <NotFoundState
      title="Capacity provider not found"
      message={`Capacity provider ${id} does not exist in the emulator.`}
      backHref={capacityPaths.list}
      backText="Go to capacity providers"
    />
  );
}
