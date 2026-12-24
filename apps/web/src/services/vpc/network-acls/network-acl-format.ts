import { MISSING_VALUE } from '../../ec2/ec2-format';

/** "3 Subnets", as the console's "Associated with" shows it. */
export function formatSubnetCount(count: number): string {
  if (count === 0) return MISSING_VALUE;
  return `${count} ${count === 1 ? 'Subnet' : 'Subnets'}`;
}
