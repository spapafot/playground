import type { FirewallProtocol, FirewallRule } from '../instances-types';

/** The console shows IPv4 and IPv6 firewalls apart; one API rule can hold sources of both. */
export type FirewallFamily = 'ipv4' | 'ipv6';

/** One row of the IPv4 or the IPv6 firewall table. */
export interface FirewallRow {
  protocol: FirewallProtocol;
  fromPort: number;
  toPort: number;
  /** CIDR blocks of the row's family. */
  sources: string[];
  /** IPv4 rows only: "lightsail-connect". */
  aliases: string[];
}

export interface FirewallApplication {
  id: string;
  label: string;
  protocol: FirewallProtocol;
  fromPort: number;
  toPort: number;
  families: readonly FirewallFamily[];
}

export const CUSTOM_APPLICATION_ID = 'custom';
export const ANY_SOURCE: Record<FirewallFamily, string> = { ipv4: '0.0.0.0/0', ipv6: '::/0' };
const LIGHTSAIL_CONNECT_ALIAS = 'lightsail-connect';
const MAX_PORT = 65_535;
const ALL_ICMP_VALUES = -1;
const ICMP_ECHO_REQUEST = 8;
const ICMPV6_ECHO_REQUEST = 128;
const BOTH: readonly FirewallFamily[] = ['ipv4', 'ipv6'];
const IPV4_OCTET = '(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const IPV4_CIDR = new RegExp(`^${IPV4_OCTET}(\\.${IPV4_OCTET}){3}(\\/(3[0-2]|[12]?\\d))?$`);
const IPV6_CIDR = /^[0-9A-Fa-f]{0,4}(:[0-9A-Fa-f]{0,4}){2,7}(\/(12[0-8]|1[01]\d|[1-9]?\d))?$/;
const PORT_RANGE = /^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/;

const CUSTOM_APPLICATION: FirewallApplication = {
  id: CUSTOM_APPLICATION_ID,
  label: 'Custom',
  protocol: 'tcp',
  fromPort: 0,
  toPort: 0,
  families: BOTH,
};

/** The console's application presets (convention: the rule dialog was not captured). */
export const FIREWALL_APPLICATIONS: readonly FirewallApplication[] = [
  CUSTOM_APPLICATION,
  {
    id: 'all',
    label: 'All protocols',
    protocol: 'all',
    fromPort: 0,
    toPort: MAX_PORT,
    families: BOTH,
  },
  {
    id: 'all-tcp',
    label: 'All TCP',
    protocol: 'tcp',
    fromPort: 0,
    toPort: MAX_PORT,
    families: BOTH,
  },
  {
    id: 'all-udp',
    label: 'All UDP',
    protocol: 'udp',
    fromPort: 0,
    toPort: MAX_PORT,
    families: BOTH,
  },
  { id: 'ssh', label: 'SSH', protocol: 'tcp', fromPort: 22, toPort: 22, families: BOTH },
  { id: 'http', label: 'HTTP', protocol: 'tcp', fromPort: 80, toPort: 80, families: BOTH },
  { id: 'https', label: 'HTTPS', protocol: 'tcp', fromPort: 443, toPort: 443, families: BOTH },
  { id: 'rdp', label: 'RDP', protocol: 'tcp', fromPort: 3389, toPort: 3389, families: BOTH },
  {
    id: 'mysql',
    label: 'MySQL/Aurora',
    protocol: 'tcp',
    fromPort: 3306,
    toPort: 3306,
    families: BOTH,
  },
  {
    id: 'postgresql',
    label: 'PostgreSQL',
    protocol: 'tcp',
    fromPort: 5432,
    toPort: 5432,
    families: BOTH,
  },
  { id: 'dns-udp', label: 'DNS (UDP)', protocol: 'udp', fromPort: 53, toPort: 53, families: BOTH },
  { id: 'dns-tcp', label: 'DNS (TCP)', protocol: 'tcp', fromPort: 53, toPort: 53, families: BOTH },
  {
    id: 'ping',
    label: 'Ping (ICMP)',
    protocol: 'icmp',
    fromPort: ICMP_ECHO_REQUEST,
    toPort: ALL_ICMP_VALUES,
    families: ['ipv4'],
  },
  {
    id: 'ping6',
    label: 'Ping (ICMPv6)',
    protocol: 'icmpv6',
    fromPort: ICMPV6_ECHO_REQUEST,
    toPort: ALL_ICMP_VALUES,
    families: ['ipv6'],
  },
];

function ruleKey(rule: Pick<FirewallRow, 'protocol' | 'fromPort' | 'toPort'>): string {
  return `${rule.protocol}:${rule.fromPort}:${rule.toPort}`;
}

/** One rule per protocol and port range: a table shows its sources together. */
export function hasSamePorts(row: FirewallRow, other: FirewallRow): boolean {
  return ruleKey(row) === ruleKey(other);
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}

/** The rows of one family's table, in the order the API lists the rules. */
export function rowsFor(rules: readonly FirewallRule[], family: FirewallFamily): FirewallRow[] {
  return rules
    .map((rule) => ({
      protocol: rule.protocol,
      fromPort: rule.fromPort,
      toPort: rule.toPort,
      sources: family === 'ipv4' ? rule.cidrs : rule.ipv6Cidrs,
      aliases: family === 'ipv4' ? rule.cidrListAliases : [],
    }))
    .filter((row) => row.sources.length > 0 || row.aliases.length > 0);
}

/** A row of a table, with what tells it from the others once the rules are read again. */
export interface KeyedFirewallRow extends FirewallRow {
  key: string;
}

/** By content: a row that was changed elsewhere is another one, which the user has not chosen. */
export function keyedRowsFor(
  rules: readonly FirewallRule[],
  family: FirewallFamily,
): KeyedFirewallRow[] {
  return rowsFor(rules, family).map((row) => ({ ...row, key: JSON.stringify(row) }));
}

/**
 * Every rule after one family's table was edited: the other family's rows are kept, and rows of
 * both with the same protocol and ports are joined into one rule, as PutInstancePublicPorts
 * replaces the whole firewall.
 */
export function replaceRows(
  rules: readonly FirewallRule[],
  family: FirewallFamily,
  rows: readonly FirewallRow[],
): FirewallRule[] {
  const ipv4Rows = family === 'ipv4' ? rows : rowsFor(rules, 'ipv4');
  const ipv6Rows = family === 'ipv6' ? rows : rowsFor(rules, 'ipv6');
  const merged = new Map<string, FirewallRule>();
  const ruleFor = (row: FirewallRow): FirewallRule => {
    const key = ruleKey(row);
    const existing = merged.get(key);
    if (existing) return existing;
    const created: FirewallRule = {
      protocol: row.protocol,
      fromPort: row.fromPort,
      toPort: row.toPort,
      cidrs: [],
      ipv6Cidrs: [],
      cidrListAliases: [],
    };
    merged.set(key, created);
    return created;
  };
  for (const row of ipv4Rows) {
    const rule = ruleFor(row);
    rule.cidrs = unique([...rule.cidrs, ...row.sources]);
    rule.cidrListAliases = unique([...rule.cidrListAliases, ...row.aliases]);
  }
  for (const row of ipv6Rows) {
    const rule = ruleFor(row);
    rule.ipv6Cidrs = unique([...rule.ipv6Cidrs, ...row.sources]);
  }
  return [...merged.values()];
}

/** The preset that matches the row exactly, or the Custom one. */
export function applicationOf(
  row: Pick<FirewallRow, 'protocol' | 'fromPort' | 'toPort'>,
): FirewallApplication {
  return (
    FIREWALL_APPLICATIONS.find(
      (application) =>
        application.id !== CUSTOM_APPLICATION_ID && ruleKey(application) === ruleKey(row),
    ) ?? CUSTOM_APPLICATION
  );
}

export function formatProtocol(protocol: FirewallProtocol): string {
  const labels: Record<FirewallProtocol, string> = {
    tcp: 'TCP',
    udp: 'UDP',
    all: 'All',
    icmp: 'ICMP',
    icmpv6: 'ICMPv6',
  };
  return labels[protocol];
}

/** "22", "8000 - 8100", "All", or ICMP's "Type 8, all codes". */
export function formatPorts(row: Pick<FirewallRow, 'protocol' | 'fromPort' | 'toPort'>): string {
  if (row.protocol === 'all') return 'All';
  if (row.protocol === 'icmp' || row.protocol === 'icmpv6') {
    const type = row.fromPort === ALL_ICMP_VALUES ? 'All types' : `Type ${row.fromPort}`;
    const code = row.toPort === ALL_ICMP_VALUES ? 'all codes' : `code ${row.toPort}`;
    return `${type}, ${code}`;
  }
  return row.fromPort === row.toPort ? String(row.fromPort) : `${row.fromPort} - ${row.toPort}`;
}

/** "Any IPv4 address", the console alias, or the CIDR blocks. */
export function formatSources(row: FirewallRow, family: FirewallFamily): string {
  const texts = row.sources.map((source) =>
    source === ANY_SOURCE[family] ? `Any ${family === 'ipv4' ? 'IPv4' : 'IPv6'} address` : source,
  );
  const aliases = row.aliases.map((alias) =>
    alias === LIGHTSAIL_CONNECT_ALIAS ? 'Lightsail browser SSH/RDP' : alias,
  );
  return [...texts, ...aliases].join(', ');
}

/** A port or a range "8000-8100", or null when it is not one within 0 to 65535. */
export function parsePortRange(text: string): [number, number] | null {
  const match = PORT_RANGE.exec(text.trim());
  if (!match) return null;
  const fromPort = Number(match[1]);
  const toPort = match[2] === undefined ? fromPort : Number(match[2]);
  if (fromPort > toPort || toPort > MAX_PORT) return null;
  return [fromPort, toPort];
}

export function isValidSource(source: string, family: FirewallFamily): boolean {
  return family === 'ipv4' ? IPV4_CIDR.test(source) : IPV6_CIDR.test(source);
}
