import type { DomainEntryInput, DomainEntrySummary, DomainEntryType } from './domains-types';

const MAX_UINT16 = 65_535;
const MAX_TXT_LENGTH = 4000;
const MAX_LABEL_LENGTH = 63;
const IPV4_OCTET_COUNT = 4;
const MAX_OCTET = 255;

const LABEL = '[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?';
const SUBDOMAIN_PATTERN = new RegExp(`^(\\*|${LABEL})(\\.${LABEL})*$`, 'i');
const LABEL_PATTERN = new RegExp(`^${LABEL}$`, 'i');
const DIGITS_PATTERN = /^\d+$/;

interface RecordTypeInfo {
  label: string;
  description: string;
  valueLabel: string;
  valuePlaceholder: string;
}

/** The record type picker (built without a capture), in DOMAIN_ENTRY_TYPES order. */
export const RECORD_TYPES: Record<DomainEntryType, RecordTypeInfo> = {
  A: {
    label: 'A record',
    description: 'Maps a domain name to an IPv4 address, or to a Lightsail resource.',
    valueLabel: 'Resolves to',
    valuePlaceholder: '192.0.2.10',
  },
  AAAA: {
    label: 'AAAA record',
    description: 'Maps a domain name to an IPv6 address, or to a Lightsail resource.',
    valueLabel: 'Resolves to',
    valuePlaceholder: '2001:db8::1',
  },
  CNAME: {
    label: 'CNAME record',
    description: 'Maps a subdomain to another domain name.',
    valueLabel: 'Maps to',
    valuePlaceholder: 'www.example.org',
  },
  MX: {
    label: 'MX record',
    description: 'Routes email for the domain to a mail server.',
    valueLabel: 'Mail server',
    valuePlaceholder: 'mail.example.com',
  },
  NS: {
    label: 'NS record',
    description: 'Delegates a subdomain to other name servers.',
    valueLabel: 'Name server',
    valuePlaceholder: 'ns1.example.net',
  },
  SRV: {
    label: 'SRV record',
    description: 'Names the host and port of a service, such as _sip._tcp.',
    valueLabel: 'Target',
    valuePlaceholder: 'sip.example.com',
  },
  TXT: {
    label: 'TXT record',
    description: 'Holds text, such as a domain verification or an SPF policy.',
    valueLabel: 'Value',
    valuePlaceholder: '"v=spf1 -all"',
  },
};

/** A record that resolves to an IP address can also be an alias of a Lightsail resource. */
export function canBeAlias(type: string): boolean {
  return type === 'A' || type === 'AAAA';
}

/** "A record", or the type itself for one Playground does not offer (SOA). */
export function formatRecordType(type: string): string {
  return type in RECORD_TYPES ? RECORD_TYPES[type as DomainEntryType].label : type;
}

/** What the record modal edits; MX and SRV values are split into their parts. */
export interface RecordDraft {
  type: DomainEntryType;
  /** "" for the zone itself, "www", or "*" for a wildcard. */
  subdomain: string;
  /** The IP address, domain name or text of A, AAAA, CNAME, NS and TXT records. */
  value: string;
  /** An A or AAAA record that resolves to a Lightsail resource. */
  isAlias: boolean;
  /** The alias's DNS name. */
  aliasTarget: string;
  priority: string;
  weight: string;
  port: string;
  /** The MX mail server or SRV target. */
  host: string;
}

export type RecordField =
  'subdomain' | 'value' | 'aliasTarget' | 'priority' | 'weight' | 'port' | 'host';
export type RecordErrors = Partial<Record<RecordField, string>>;

export function emptyRecordDraft(type: DomainEntryType = 'A'): RecordDraft {
  return {
    type,
    subdomain: '',
    value: '',
    isAlias: false,
    aliasTarget: '',
    priority: '10',
    weight: '10',
    port: '',
    host: '',
  };
}

/** The full record name: "www" in example.com is www.example.com, "" is the zone itself. */
export function recordName(subdomain: string, zoneName: string): string {
  const trimmed = subdomain.trim();
  return trimmed ? `${trimmed}.${zoneName}` : zoneName;
}

/** The part of a record name before the zone: "www" for www.example.com, "" for the zone. */
export function subdomainOf(name: string, zoneName: string): string {
  const suffix = `.${zoneName}`;
  if (name.toLowerCase() === zoneName.toLowerCase()) return '';
  return name.toLowerCase().endsWith(suffix.toLowerCase())
    ? name.slice(0, name.length - suffix.length)
    : name;
}

/** A draft for editing a stored record. */
export function draftFromEntry(entry: DomainEntrySummary, zoneName: string): RecordDraft {
  const type = (entry.type in RECORD_TYPES ? entry.type : 'TXT') as DomainEntryType;
  const draft = { ...emptyRecordDraft(type), subdomain: subdomainOf(entry.name, zoneName) };
  const parts = entry.target.split(' ');
  if (canBeAlias(type) && entry.isAlias) {
    return { ...draft, isAlias: true, aliasTarget: entry.target };
  }
  if (type === 'MX' && parts.length === 2) {
    return { ...draft, priority: parts[0] ?? '', host: parts[1] ?? '' };
  }
  if (type === 'SRV' && parts.length === 4) {
    const [priority = '', weight = '', port = '', host = ''] = parts;
    return { ...draft, priority, weight, port, host };
  }
  return { ...draft, value: entry.target };
}

/** The stored target: "10 mail.example.com" for MX, "1 10 5060 sip.example.com" for SRV. */
export function draftTarget(draft: RecordDraft): string {
  switch (draft.type) {
    case 'A':
    case 'AAAA':
      return draft.isAlias ? draft.aliasTarget : draft.value.trim();
    case 'MX':
      return `${draft.priority.trim()} ${draft.host.trim()}`;
    case 'SRV':
      return [draft.priority, draft.weight, draft.port, draft.host]
        .map((part) => part.trim())
        .join(' ');
    default:
      return draft.value.trim();
  }
}

export function toEntryInput(draft: RecordDraft, zoneName: string): DomainEntryInput {
  return {
    name: recordName(draft.subdomain, zoneName),
    type: draft.type,
    target: draftTarget(draft),
    isAlias: canBeAlias(draft.type) && draft.isAlias,
  };
}

export function isIpv4Address(value: string): boolean {
  const octets = value.split('.');
  return (
    octets.length === IPV4_OCTET_COUNT &&
    octets.every(
      (octet) =>
        DIGITS_PATTERN.test(octet) &&
        Number(octet) <= MAX_OCTET &&
        (octet === '0' || !octet.startsWith('0')),
    )
  );
}

export function isIpv6Address(value: string): boolean {
  if (!value.includes(':') || /[^0-9a-f:.]/i.test(value)) return false;
  try {
    // The URL parser validates bracketed IPv6 literals, including compressed and IPv4 forms
    return new URL(`http://[${value}]/`).hostname.length > 2;
  } catch {
    return false;
  }
}

/** A domain name with at least two labels; a trailing dot is accepted. */
export function isHostName(value: string): boolean {
  const name = value.endsWith('.') ? value.slice(0, -1) : value;
  const labels = name.split('.');
  return (
    labels.length >= 2 &&
    labels.every((label) => label.length <= MAX_LABEL_LENGTH && LABEL_PATTERN.test(label))
  );
}

function numberError(value: string, label: string): string | undefined {
  const trimmed = value.trim();
  return DIGITS_PATTERN.test(trimmed) && Number(trimmed) <= MAX_UINT16
    ? undefined
    : `Enter a ${label} from 0 to 65,535.`;
}

function hostError(value: string): string | undefined {
  return isHostName(value.trim()) ? undefined : 'Enter a domain name such as mail.example.com.';
}

function valueError(draft: RecordDraft): string | undefined {
  const value = draft.value.trim();
  switch (draft.type) {
    case 'A':
      return isIpv4Address(value) ? undefined : 'Enter an IPv4 address such as 192.0.2.10.';
    case 'AAAA':
      return isIpv6Address(value) ? undefined : 'Enter an IPv6 address such as 2001:db8::1.';
    case 'CNAME':
    case 'NS':
      return isHostName(value) ? undefined : 'Enter a domain name such as www.example.org.';
    case 'TXT':
      if (!value) return 'Enter the text of the record.';
      return value.length <= MAX_TXT_LENGTH ? undefined : 'Use at most 4,000 characters.';
    default:
      return undefined;
  }
}

/** The fields to fix before the record can be saved (empty when it is valid). */
export function recordDraftErrors(draft: RecordDraft): RecordErrors {
  const errors: RecordErrors = {};
  const subdomain = draft.subdomain.trim();
  if (subdomain && !SUBDOMAIN_PATTERN.test(subdomain)) {
    errors.subdomain =
      'Use letters, numbers, hyphens and underscores, with dots between the parts; * as the first part makes a wildcard.';
  }
  if (draft.type === 'MX') {
    errors.priority = numberError(draft.priority, 'priority');
    errors.host = hostError(draft.host);
  } else if (draft.type === 'SRV') {
    errors.priority = numberError(draft.priority, 'priority');
    errors.weight = numberError(draft.weight, 'weight');
    errors.port = numberError(draft.port, 'port');
    errors.host = hostError(draft.host);
  } else if (canBeAlias(draft.type) && draft.isAlias) {
    if (!draft.aliasTarget) {
      errors.aliasTarget = 'Choose a load balancer, distribution or container service.';
    }
  } else {
    errors.value = valueError(draft);
  }
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  ) as RecordErrors;
}
