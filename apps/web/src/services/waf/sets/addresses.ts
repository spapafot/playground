import type { AddressVersion } from '../waf-types';

const PREFIX_PATTERN = /^\d{1,3}$/;
const OCTET_PATTERN = /^(0|[1-9]\d{0,2})$/;
const OCTET_MAX = 255;
const PREFIX_MAX: Readonly<Record<AddressVersion, number>> = { IPV4: 32, IPV6: 128 };

export const ADDRESS_VERSION_LABELS: Readonly<Record<AddressVersion, string>> = {
  IPV4: 'IPv4',
  IPV6: 'IPv6',
};

export const ADDRESS_EXAMPLES: Readonly<Record<AddressVersion, string>> = {
  IPV4: '10.0.0.0/32',
  IPV6: '2001:db8::/32',
};

function isIpv4(address: string): boolean {
  const octets = address.split('.');
  return (
    octets.length === 4 &&
    octets.every((octet) => OCTET_PATTERN.test(octet) && Number(octet) <= OCTET_MAX)
  );
}

function isIpv6(address: string): boolean {
  if (!address.includes(':') || !/^[\da-f:.]+$/i.test(address)) return false;
  try {
    // The browser knows all ways to write one
    return new URL(`http://[${address}]/`).hostname.length > 0;
  } catch {
    return false;
  }
}

/** Whether WAF takes the address: with a prefix length, and not for all addresses (/0). */
export function isAddress(text: string, version: AddressVersion): boolean {
  const [address = '', prefix = '', ...rest] = text.split('/');
  if (rest.length > 0 || !PREFIX_PATTERN.test(prefix)) return false;
  const isLength = Number(prefix) >= 1 && Number(prefix) <= PREFIX_MAX[version];
  return isLength && (version === 'IPV4' ? isIpv4(address) : isIpv6(address));
}

/** The addresses of a text with one on each line. */
export function parseLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Names the lines that are no addresses. Undefined when all are. */
export function findAddressesError(
  addresses: readonly string[],
  version: AddressVersion,
): string | undefined {
  const wrong = addresses.filter((address) => !isAddress(address, version));
  if (wrong.length === 0) return undefined;
  return `Enter ${ADDRESS_VERSION_LABELS[version]} addresses in CIDR format, such as ${ADDRESS_EXAMPLES[version]}. Not valid: ${wrong.slice(0, 3).join(', ')}${wrong.length > 3 ? ` and ${wrong.length - 3} more` : ''}`;
}
