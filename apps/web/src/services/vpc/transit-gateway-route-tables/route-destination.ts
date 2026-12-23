import { alignCidr, formatIpv4Cidr, parseIpv4Cidr } from '../components/cidr';
import { normalizeIpv6Cidr, parseIpv6Cidr } from '../components/ipv6-cidr';

export const DESTINATION_ERROR = 'Enter a CIDR block such as 10.0.0.0/16 or 2001:db8::/32.';

/** The IPv4 or IPv6 block without host bits, as EC2 saves it. Null for anything else. */
export function toDestination(text: string): string | null {
  const ipv4 = parseIpv4Cidr(text);
  if (ipv4) return formatIpv4Cidr(alignCidr(ipv4));
  return parseIpv6Cidr(text) ? normalizeIpv6Cidr(text) : null;
}
