import { RouterLink } from '../../../components/RouterLink';
import { MISSING_VALUE } from '../../ec2/ec2-format';
import { ec2Paths } from '../../ec2/ec2-paths';

/** The mirror source as a link to its EC2 page. */
export function NetworkInterfaceLink({ id }: { id: string | null }) {
  if (!id) return <>{MISSING_VALUE}</>;
  return <RouterLink href={ec2Paths.networkInterface(id)}>{id}</RouterLink>;
}
