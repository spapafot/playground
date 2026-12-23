import { RouterLink } from '../../../components/RouterLink';
import { MISSING_VALUE } from '../ec2-format';
import { capacityReservationPaths } from './capacity-reservations-paths';

/** The ID as a link to the reservation, or "-" without one. */
export function CapacityReservationLink({ id }: { id: string | null }) {
  if (!id) return <>{MISSING_VALUE}</>;
  return <RouterLink href={capacityReservationPaths.detail(id)}>{id}</RouterLink>;
}
