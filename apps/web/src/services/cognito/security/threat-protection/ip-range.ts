const MAX_IPV4_PREFIX = 32;
const MAX_IPV6_PREFIX = 128;
const IPV4_PART = '(25[0-5]|2[0-4]\\d|1?\\d?\\d)';
const IPV4_PATTERN = new RegExp(`^${IPV4_PART}(\\.${IPV4_PART}){3}$`);

function isIpv6(address: string): boolean {
  // The URL parser knows every way to shorten an IPv6 address
  return (
    /^[\da-f:.]+$/i.test(address) && address.includes(':') && URL.canParse(`http://[${address}]`)
  );
}

function isIpRange(range: string): boolean {
  const [address = '', prefix = '', ...rest] = range.split('/');
  if (rest.length > 0 || !/^\d{1,3}$/.test(prefix)) return false;
  if (IPV4_PATTERN.test(address)) return Number(prefix) <= MAX_IPV4_PREFIX;
  return isIpv6(address) && Number(prefix) <= MAX_IPV6_PREFIX;
}

/** Cognito stores any text, and a range that is none never matches an address. */
export function validateIpRange(range: string, earlier: readonly string[]): string | undefined {
  const trimmed = range.trim();
  if (!isIpRange(trimmed)) return 'Enter a range in CIDR notation, such as 192.0.2.0/24.';
  const isDuplicate = earlier.some((other) => other.trim() === trimmed);
  return isDuplicate ? 'This range is already in the list.' : undefined;
}
