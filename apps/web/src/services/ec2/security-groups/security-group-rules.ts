import { formatIpv4Cidr, parseIpv4Cidr } from '../../vpc/components/cidr';
import { MISSING_VALUE } from '../ec2-format';
import { isIpv6Address } from '../network-interfaces/ip-address-drafts';
import type { RuleDirection, RuleInput, SecurityGroupRule } from './security-group-types';

const ALL_PROTOCOLS = '-1';
const ALL_PORTS = -1;
const MAX_PORT = 65535;
const MAX_PROTOCOL_NUMBER = 255;
const MAX_DESCRIPTION_LENGTH = 255;
const MAX_IPV6_PREFIX = 128;
const ANYWHERE_IPV4 = '0.0.0.0/0';
const ANYWHERE_IPV6 = '::/0';
const ALL_LABEL = 'All';
const NOT_APPLICABLE = 'N/A';

/** Protocol names next to the numbers EC2 also accepts. */
const PROTOCOL_ALIASES: Record<string, string> = {
  '6': 'tcp',
  '17': 'udp',
  '1': 'icmp',
  '58': 'icmpv6',
};

type PortSetting = 'editable' | 'all' | 'icmp' | readonly [number, number];

export interface RuleType {
  id: string;
  label: string;
  /** 'custom' means the user types a protocol number. */
  protocol: 'tcp' | 'udp' | 'icmp' | 'icmpv6' | '-1' | 'custom';
  ports: PortSetting;
}

function fixedPort(id: string, label: string, port: number, protocol: 'tcp' | 'udp' = 'tcp') {
  return { id, label, protocol, ports: [port, port] as const } satisfies RuleType;
}

/** The console's rule types, in its order; protocol and port are fixed for the named ones. */
export const RULE_TYPES: readonly RuleType[] = [
  { id: 'custom-tcp', label: 'Custom TCP', protocol: 'tcp', ports: 'editable' },
  { id: 'custom-udp', label: 'Custom UDP', protocol: 'udp', ports: 'editable' },
  { id: 'custom-icmp', label: 'Custom ICMP - IPv4', protocol: 'icmp', ports: 'icmp' },
  { id: 'custom-protocol', label: 'Custom protocol', protocol: 'custom', ports: 'all' },
  { id: 'all-tcp', label: 'All TCP', protocol: 'tcp', ports: [0, MAX_PORT] },
  { id: 'all-udp', label: 'All UDP', protocol: 'udp', ports: [0, MAX_PORT] },
  { id: 'all-icmp', label: 'All ICMP - IPv4', protocol: 'icmp', ports: 'all' },
  { id: 'all-icmpv6', label: 'All ICMP - IPv6', protocol: 'icmpv6', ports: 'all' },
  { id: 'all-traffic', label: 'All traffic', protocol: ALL_PROTOCOLS, ports: 'all' },
  fixedPort('ssh', 'SSH', 22),
  fixedPort('smtp', 'SMTP', 25),
  fixedPort('dns-udp', 'DNS (UDP)', 53, 'udp'),
  fixedPort('dns-tcp', 'DNS (TCP)', 53),
  fixedPort('http', 'HTTP', 80),
  fixedPort('pop3', 'POP3', 110),
  fixedPort('imap', 'IMAP', 143),
  fixedPort('ldap', 'LDAP', 389),
  fixedPort('https', 'HTTPS', 443),
  fixedPort('smb', 'SMB', 445),
  fixedPort('smtps', 'SMTPS', 465),
  fixedPort('imaps', 'IMAPS', 993),
  fixedPort('pop3s', 'POP3S', 995),
  fixedPort('mssql', 'MS SQL', 1433),
  fixedPort('nfs', 'NFS', 2049),
  fixedPort('mysql', 'MYSQL/Aurora', 3306),
  fixedPort('rdp', 'RDP', 3389),
  fixedPort('redshift', 'Redshift', 5439),
  fixedPort('postgresql', 'PostgreSQL', 5432),
  fixedPort('oracle-rds', 'Oracle-RDS', 1521),
  fixedPort('winrm-http', 'WinRM-HTTP', 5985),
  fixedPort('winrm-https', 'WinRM-HTTPS', 5986),
  fixedPort('elastic-graphics', 'Elastic Graphics', 2007),
];

/** The ICMP message types of "Custom ICMP - IPv4", by type number. */
export const ICMP_TYPES: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0, label: 'Echo Reply' },
  { value: 3, label: 'Destination Unreachable' },
  { value: 4, label: 'Source Quench' },
  { value: 5, label: 'Redirect Message' },
  { value: 8, label: 'Echo Request' },
  { value: 9, label: 'Router Advertisement' },
  { value: 10, label: 'Router Solicitation' },
  { value: 11, label: 'Time Exceeded' },
  { value: 12, label: 'Parameter Problem: Bad IP header' },
  { value: 13, label: 'Timestamp' },
  { value: 14, label: 'Timestamp Reply' },
  { value: 15, label: 'Information Request' },
  { value: 16, label: 'Information Reply' },
  { value: 17, label: 'Address Mask Request' },
  { value: 18, label: 'Address Mask Reply' },
];

const DEFAULT_ICMP_TYPE = 8;

function ruleTypeById(id: string): RuleType {
  return RULE_TYPES.find((type) => type.id === id) ?? (RULE_TYPES[0] as RuleType);
}

function normalizedProtocol(protocol: string): string {
  const lower = protocol.toLowerCase();
  return PROTOCOL_ALIASES[lower] ?? lower;
}

type RulePorts = Pick<SecurityGroupRule, 'ipProtocol' | 'fromPort' | 'toPort'>;

/** The type an existing rule shows: the named type whose protocol and ports match, or custom. */
export function ruleTypeOf(rule: RulePorts): RuleType {
  const protocol = normalizedProtocol(rule.ipProtocol);
  if (protocol === ALL_PROTOCOLS) return ruleTypeById('all-traffic');
  if (protocol === 'icmpv6') return ruleTypeById('all-icmpv6');
  if (protocol === 'icmp') {
    return rule.fromPort === null || rule.fromPort === ALL_PORTS
      ? ruleTypeById('all-icmp')
      : ruleTypeById('custom-icmp');
  }
  if (protocol === 'tcp' || protocol === 'udp') {
    const named = RULE_TYPES.find(
      (type) =>
        type.protocol === protocol &&
        Array.isArray(type.ports) &&
        type.ports[0] === rule.fromPort &&
        type.ports[1] === rule.toPort,
    );
    return named ?? ruleTypeById(protocol === 'tcp' ? 'custom-tcp' : 'custom-udp');
  }
  return ruleTypeById('custom-protocol');
}

export function icmpTypeLabel(type: number | null): string {
  return ICMP_TYPES.find((icmpType) => icmpType.value === type)?.label ?? String(type);
}

/** The Protocol column: "TCP", "UDP", "ICMP", "All", an ICMP message type or a number. */
export function formatProtocol(rule: RulePorts): string {
  const type = ruleTypeOf(rule);
  if (type.id === 'custom-icmp') return icmpTypeLabel(rule.fromPort);
  if (type.protocol === ALL_PROTOCOLS) return ALL_LABEL;
  if (type.protocol === 'icmpv6') return 'IPv6 ICMP';
  if (type.protocol === 'custom') return rule.ipProtocol;
  return type.protocol.toUpperCase();
}

/** An ICMP rule has the code of its message type in place of the last port. */
function icmpCodeText(rule: RulePorts): string {
  return rule.toPort === null || rule.toPort === ALL_PORTS ? NOT_APPLICABLE : `Code ${rule.toPort}`;
}

/**
 * The Port range column: "22", "8000 - 8100", "0 - 65535", "All", and for an ICMP message type
 * "N/A" or "Code 4".
 */
export function formatPortRange(rule: RulePorts): string {
  const type = ruleTypeOf(rule);
  if (type.ports === 'icmp') return icmpCodeText(rule);
  if (type.ports === 'all' || rule.fromPort === null) return ALL_LABEL;
  if (rule.fromPort === rule.toPort) return String(rule.fromPort);
  return `${rule.fromPort} - ${rule.toPort}`;
}

/** The Source or Destination column; a group shows as "<sg id> / <group name>". */
export function formatRuleSource(rule: SecurityGroupRule): string {
  if (rule.referencedGroupId) {
    return rule.referencedGroupName
      ? `${rule.referencedGroupId} / ${rule.referencedGroupName}`
      : rule.referencedGroupId;
  }
  return rule.cidrIpv4 ?? rule.cidrIpv6 ?? rule.prefixListId ?? MISSING_VALUE;
}

/** "IPv4" or "IPv6" for CIDR sources; groups and prefix lists have none. */
export function formatIpVersion(rule: SecurityGroupRule): string {
  if (rule.cidrIpv4) return 'IPv4';
  if (rule.cidrIpv6) return 'IPv6';
  return MISSING_VALUE;
}

export function permissionEntriesLabel(count: number): string {
  return `${count} Permission ${count === 1 ? 'entry' : 'entries'}`;
}

export type SourceType = 'custom' | 'anywhere-ipv4' | 'anywhere-ipv6';

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  custom: 'Custom',
  'anywhere-ipv4': 'Anywhere-IPv4',
  'anywhere-ipv6': 'Anywhere-IPv6',
};

export const ANYWHERE_SOURCES: Record<Exclude<SourceType, 'custom'>, string> = {
  'anywhere-ipv4': ANYWHERE_IPV4,
  'anywhere-ipv6': ANYWHERE_IPV6,
};

export function sourceTypeOf(source: string): SourceType {
  if (source === ANYWHERE_IPV4) return 'anywhere-ipv4';
  if (source === ANYWHERE_IPV6) return 'anywhere-ipv6';
  return 'custom';
}

export function isOpenToAnywhere(source: string): boolean {
  return source === ANYWHERE_IPV4 || source === ANYWHERE_IPV6;
}

/** One row of a rule editor while it is being edited. */
export interface RuleDraft {
  /** Keeps React rows stable while rows are added and removed. */
  key: string;
  /** Set for an existing rule. */
  ruleId?: string;
  typeId: string;
  /** Custom TCP / UDP: "22" or "8000-8100". */
  portRange: string;
  /** Custom protocol: the protocol number. */
  protocolNumber: string;
  /** Custom ICMP - IPv4: the message type number. */
  icmpType: number;
  /** A CIDR block, a security group ID or a prefix list ID; empty when none is chosen. */
  source: string;
  description: string;
  /**
   * An existing rule only: what its protocol and port fields started from. The row shows an ICMP
   * rule without its code, for example, so an untouched row must send back what EC2 has. The
   * description can have spaces around it, which a new one loses.
   */
  loaded?: { fields: PortFields; ports: RulePorts; description: string };
}

type PortFields = Pick<RuleDraft, 'typeId' | 'portRange' | 'protocolNumber' | 'icmpType'>;

let draftCounter = 0;

function nextDraftKey(): string {
  draftCounter += 1;
  return `rule-${draftCounter}`;
}

/** "Add rule": Custom TCP with no port and no source (convention). */
export function newRuleDraft(): RuleDraft {
  return {
    key: nextDraftKey(),
    typeId: 'custom-tcp',
    portRange: '',
    protocolNumber: '',
    icmpType: DEFAULT_ICMP_TYPE,
    source: '',
    description: '',
  };
}

/** The outbound rule a new group starts with: All traffic to 0.0.0.0/0. */
export function defaultOutboundDraft(): RuleDraft {
  return { ...newRuleDraft(), typeId: 'all-traffic', source: ANYWHERE_IPV4 };
}

function sourceOf(rule: SecurityGroupRule): string {
  return rule.cidrIpv4 ?? rule.cidrIpv6 ?? rule.prefixListId ?? rule.referencedGroupId ?? '';
}

function portRangeText(rule: RulePorts): string {
  if (rule.fromPort === null) return '';
  return rule.fromPort === rule.toPort ? String(rule.fromPort) : `${rule.fromPort}-${rule.toPort}`;
}

/** An existing rule as an editor row; keepRuleId is false when the rule is copied. */
export function toRuleDraft(rule: SecurityGroupRule, keepRuleId = true): RuleDraft {
  const type = ruleTypeOf(rule);
  const fields: PortFields = {
    typeId: type.id,
    portRange: type.ports === 'editable' ? portRangeText(rule) : '',
    protocolNumber: type.protocol === 'custom' ? rule.ipProtocol : '',
    icmpType: type.ports === 'icmp' && rule.fromPort !== null ? rule.fromPort : DEFAULT_ICMP_TYPE,
  };
  const description = rule.description ?? '';
  return {
    key: nextDraftKey(),
    ruleId: keepRuleId ? rule.ruleId : undefined,
    ...fields,
    loaded: {
      fields,
      ports: { ipProtocol: rule.ipProtocol, fromPort: rule.fromPort, toPort: rule.toPort },
      description,
    },
    source: sourceOf(rule),
    description,
  };
}

export function ruleTypeOfDraft(draft: RuleDraft): RuleType {
  return ruleTypeById(draft.typeId);
}

const PORT_RANGE_PATTERN = /^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/;

function parsePortRange(text: string): [number, number] | null {
  const match = PORT_RANGE_PATTERN.exec(text.trim());
  if (!match) return null;
  const fromPort = Number(match[1]);
  const toPort = match[2] === undefined ? fromPort : Number(match[2]);
  if (fromPort > MAX_PORT || toPort > MAX_PORT || fromPort > toPort) return null;
  return [fromPort, toPort];
}

/** EC2 refuses leading zeros, which the parser accepts. */
function isIpv4Cidr(text: string): boolean {
  const parsed = parseIpv4Cidr(text);
  return parsed !== null && formatIpv4Cidr(parsed) === text;
}

function isIpv6Cidr(text: string): boolean {
  const [address, prefix, ...rest] = text.split('/');
  if (rest.length > 0 || address === undefined || prefix === undefined) return false;
  return (
    isIpv6Address(address) &&
    /^(?:0|[1-9]\d{0,2})$/.test(prefix) &&
    Number(prefix) <= MAX_IPV6_PREFIX
  );
}

const GROUP_ID_PATTERN = /^sg-[0-9a-f]+$/;
const PREFIX_LIST_ID_PATTERN = /^pl-[0-9a-f]+$/;

export function isValidSource(source: string): boolean {
  return (
    isIpv4Cidr(source) ||
    isIpv6Cidr(source) ||
    GROUP_ID_PATTERN.test(source) ||
    PREFIX_LIST_ID_PATTERN.test(source)
  );
}

/** Protocols that need ports or a message type, which "Custom protocol" has no field for. */
const TYPES_WITH_PORTS: Readonly<Record<string, string>> = {
  '1': 'Custom ICMP - IPv4',
  '6': 'Custom TCP',
  '17': 'Custom UDP',
};

/** What EC2 takes in the names and descriptions of security groups and their rules. */
export const ALLOWED_CHARACTERS = 'a-z, A-Z, 0-9, spaces and ._-:/()#,@[]+=&;{}!$*';
const ALLOWED_TEXT_PATTERN = /^[a-zA-Z0-9 ._\-:/()#,@[\]+=&;{}!$*]*$/;

export function hasAllowedCharacters(text: string): boolean {
  return ALLOWED_TEXT_PATTERN.test(text);
}

export interface RuleDraftErrors {
  portRange?: string;
  protocolNumber?: string;
  source?: string;
  description?: string;
}

/** The row's errors, empty when it can be saved. */
export function validateRuleDraft(draft: RuleDraft, direction: RuleDirection): RuleDraftErrors {
  const type = ruleTypeOfDraft(draft);
  const errors: RuleDraftErrors = {};
  if (type.ports === 'editable') {
    if (!draft.portRange.trim()) errors.portRange = 'Enter a port range.';
    else if (!parsePortRange(draft.portRange)) {
      errors.portRange = 'Enter a valid port range from 0 to 65535, such as 22 or 8000-8100.';
    }
  }
  if (type.protocol === 'custom') {
    const value = draft.protocolNumber.trim();
    if (!/^(?:0|[1-9]\d{0,2})$/.test(value) || Number(value) > MAX_PROTOCOL_NUMBER) {
      errors.protocolNumber = 'Enter a protocol number from 0 to 255.';
    } else if (TYPES_WITH_PORTS[value]) {
      errors.protocolNumber = `Choose the type ${TYPES_WITH_PORTS[value]} for protocol ${value}.`;
    }
  }
  if (!draft.source) {
    errors.source = direction === 'inbound' ? 'Enter a source.' : 'Enter a destination.';
  } else if (!isValidSource(draft.source)) {
    errors.source = 'Enter a valid CIDR block, security group ID or prefix list ID.';
  }
  if (draft.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = 'Descriptions can have up to 255 characters.';
  } else if (!hasAllowedCharacters(draft.description)) {
    errors.description = `Descriptions can include only ${ALLOWED_CHARACTERS}.`;
  }
  return errors;
}

export function hasRuleErrors(errors: RuleDraftErrors): boolean {
  return Object.values(errors).some(Boolean);
}

function sourceFields(
  source: string,
): Pick<RuleInput, 'cidrIpv4' | 'cidrIpv6' | 'prefixListId' | 'referencedGroupId'> {
  if (GROUP_ID_PATTERN.test(source)) return { referencedGroupId: source };
  if (PREFIX_LIST_ID_PATTERN.test(source)) return { prefixListId: source };
  if (source.includes(':')) return { cidrIpv6: source };
  return { cidrIpv4: source };
}

function portsOf(draft: RuleDraft, type: RuleType): [number | null, number | null] {
  if (type.ports === 'editable') return parsePortRange(draft.portRange) ?? [null, null];
  if (type.ports === 'icmp') return [draft.icmpType, ALL_PORTS];
  if (type.ports === 'all') {
    return type.protocol === 'icmp' || type.protocol === 'icmpv6'
      ? [ALL_PORTS, ALL_PORTS]
      : [null, null];
  }
  return [type.ports[0], type.ports[1]];
}

/** The protocol and ports that EC2 has, while the user has not touched the fields for them. */
function untouchedPorts(draft: RuleDraft): RulePorts | null {
  if (!draft.loaded) return null;
  const { fields, ports } = draft.loaded;
  const isUntouched =
    fields.typeId === draft.typeId &&
    fields.portRange === draft.portRange &&
    fields.protocolNumber === draft.protocolNumber &&
    fields.icmpType === draft.icmpType;
  return isUntouched ? ports : null;
}

function enteredPorts(draft: RuleDraft): RulePorts {
  const type = ruleTypeOfDraft(draft);
  const [fromPort, toPort] = portsOf(draft, type);
  return {
    ipProtocol: type.protocol === 'custom' ? draft.protocolNumber.trim() : type.protocol,
    fromPort,
    toPort,
  };
}

function descriptionOf(draft: RuleDraft): string | undefined {
  const isUntouched = draft.description === draft.loaded?.description;
  return (isUntouched ? draft.description : draft.description.trim()) || undefined;
}

/** A valid row as the API takes it. */
export function toRuleInput(draft: RuleDraft): RuleInput {
  return {
    ruleId: draft.ruleId,
    ...(untouchedPorts(draft) ?? enteredPorts(draft)),
    ...sourceFields(draft.source.trim()),
    description: descriptionOf(draft),
  };
}

/** The Protocol and Port range text of an editor row whose type fixes them. */
export function draftProtocolText(draft: RuleDraft): string {
  const type = ruleTypeOfDraft(draft);
  if (type.protocol === ALL_PROTOCOLS) return ALL_LABEL;
  if (type.protocol === 'icmpv6') return 'IPv6 ICMP';
  if (type.protocol === 'custom') return draft.protocolNumber;
  return type.protocol.toUpperCase();
}

export function draftPortRangeText(draft: RuleDraft): string {
  const type = ruleTypeOfDraft(draft);
  if (type.ports === 'editable') return draft.portRange;
  if (type.ports === 'all') return ALL_LABEL;
  if (type.ports === 'icmp') return icmpCodeText(untouchedPorts(draft) ?? enteredPorts(draft));
  return type.ports[0] === type.ports[1]
    ? String(type.ports[0])
    : `${type.ports[0]} - ${type.ports[1]}`;
}
