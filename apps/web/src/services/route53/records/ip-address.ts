const IPV4_PATTERN = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV4_BITS = 32;
const IPV6_BITS = 128;

export function isIpv4(text: string): boolean {
  return IPV4_PATTERN.test(text);
}

export function isIpv6(text: string): boolean {
  // The URL parser of the browser knows every short form, and refuses a zone ID
  if (!text.includes(':') || !/^[0-9a-f:.]+$/i.test(text)) return false;
  return URL.canParse(`http://[${text}]/`);
}

export function isIpAddress(text: string): boolean {
  return isIpv4(text) || isIpv6(text);
}

/** "192.0.2.0/24" or "2001:db8::/32". */
export function isCidrBlock(text: string): boolean {
  const [address = '', prefix = '', ...rest] = text.split('/');
  if (rest.length > 0 || !/^\d{1,3}$/.test(prefix)) return false;
  const bits = Number(prefix);
  return isIpv4(address) ? bits <= IPV4_BITS : isIpv6(address) && bits <= IPV6_BITS;
}
