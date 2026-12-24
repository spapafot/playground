import { RouterLink } from '../../../components/RouterLink';
import { MISSING_VALUE } from '../ec2-format';
import { dedicatedHostPaths } from './dedicated-hosts-paths';

/** The ID as a link to the host, or "-" without one. */
export function DedicatedHostLink({ id }: { id: string | null }) {
  if (!id) return <>{MISSING_VALUE}</>;
  return <RouterLink href={dedicatedHostPaths.detail(id)}>{id}</RouterLink>;
}
