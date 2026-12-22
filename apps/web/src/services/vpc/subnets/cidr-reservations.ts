import { cidrsOverlap, containsCidr, parseIpv4Cidr } from '../components/cidr';
import { alignIpv6Cidr, containsIpv6Cidr, parseIpv6Cidr } from '../components/ipv6-cidr';
import type { CidrReservation, CidrReservationType } from './subnet-types';

export type IpVersion = CidrReservation['ipVersion'];

export const RESERVATION_TYPES: ReadonlyArray<{
  value: CidrReservationType;
  label: string;
  description: string;
}> = [
  {
    value: 'prefix',
    label: 'Prefix',
    description: 'Only for the prefixes that are assigned to network interfaces.',
  },
  {
    value: 'explicit',
    label: 'Explicit',
    description: 'Only for the addresses that you assign by hand.',
  },
];

/** EC2 limits most descriptions to 255 characters. */
export const MAX_DESCRIPTION_LENGTH = 255;
export const DESCRIPTION_ERROR = 'The description can be up to 255 characters long.';

export const IPV4_FORMAT_ERROR = 'Enter an IPv4 CIDR block such as 10.0.0.16/28.';
export const IPV6_FORMAT_ERROR = 'Enter an IPv6 CIDR block such as 2001:db8::/80.';

export function formatReservationType(type: string | null): string {
  return RESERVATION_TYPES.find((option) => option.value === type)?.label ?? type ?? '-';
}

function overlapsIpv6(first: string, second: string): boolean {
  const [one, two] = [parseIpv6Cidr(first), parseIpv6Cidr(second)];
  if (!one || !two) return false;
  return one.prefix <= two.prefix ? containsIpv6Cidr(one, two) : containsIpv6Cidr(two, one);
}

function overlapsIpv4(first: string, second: string): boolean {
  const [one, two] = [parseIpv4Cidr(first), parseIpv4Cidr(second)];
  return one !== null && two !== null && cidrsOverlap(one, two);
}

/** Whether the text is a block of the family that lies in the subnet's block; null when not one. */
function isInSubnet(ipVersion: IpVersion, text: string, subnetCidr: string): boolean | null {
  if (ipVersion === 'ipv4') {
    const [cidr, subnet] = [parseIpv4Cidr(text), parseIpv4Cidr(subnetCidr)];
    return cidr && subnet ? containsCidr(subnet, cidr) : null;
  }
  const [cidr, subnet] = [parseIpv6Cidr(text), parseIpv6Cidr(subnetCidr)];
  return cidr && subnet ? containsIpv6Cidr(alignIpv6Cidr(subnet), cidr) : null;
}

/** The error text for a new reservation's block, or undefined when the subnet can reserve it. */
export function reservationCidrError(
  ipVersion: IpVersion,
  text: string,
  subnetCidr: string,
  reservations: readonly CidrReservation[],
): string | undefined {
  const isInside = isInSubnet(ipVersion, text, subnetCidr);
  if (isInside === null) return ipVersion === 'ipv4' ? IPV4_FORMAT_ERROR : IPV6_FORMAT_ERROR;
  if (!isInside) return `The CIDR block must be within the subnet CIDR block ${subnetCidr}.`;
  const overlaps = ipVersion === 'ipv4' ? overlapsIpv4 : overlapsIpv6;
  const taken = reservations.find((reservation) => overlaps(reservation.cidrBlock, text));
  return taken ? `The CIDR block overlaps the reservation ${taken.cidrBlock}.` : undefined;
}
