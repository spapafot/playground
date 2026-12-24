/** Values the rules of network ACLs and of traffic mirror filters have in common. */

const MAX_PORT = 65_535;

export const PORT_RANGE_ERROR = `Enter a port from 0 to ${MAX_PORT} or a range such as 1024-${MAX_PORT}.`;

export interface PortRange {
  from: number;
  to: number;
}

export const TCP = '6';
export const UDP = '17';
export const ICMP = '1';
export const ICMPV6 = '58';

const PROTOCOL_NAMES: Readonly<Record<string, string>> = {
  [TCP]: 'TCP',
  [UDP]: 'UDP',
  [ICMP]: 'ICMP',
  [ICMPV6]: 'IPv6 ICMP',
};

/** "TCP (6)", or the bare number of a protocol without a name here. */
export function formatProtocolNumber(protocol: string): string {
  const name = PROTOCOL_NAMES[protocol];
  return name ? `${name} (${protocol})` : protocol;
}

export function parseWholeNumber(text: string, minimum: number, maximum: number): number | null {
  if (!/^-?\d+$/.test(text.trim())) return null;
  const value = Number(text);
  return value >= minimum && value <= maximum ? value : null;
}

/** "443" or "1024-65535". */
export function parsePortRange(text: string): PortRange | null {
  const [fromText = '', toText = fromText, ...rest] = text.split('-');
  const from = parseWholeNumber(fromText, 0, MAX_PORT);
  const to = parseWholeNumber(toText, 0, MAX_PORT);
  if (rest.length > 0 || from === null || to === null || from > to) return null;
  return { from, to };
}

export function isEveryPort({ from, to }: PortRange): boolean {
  return from === 0 && to === MAX_PORT;
}
