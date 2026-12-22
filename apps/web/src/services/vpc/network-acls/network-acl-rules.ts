import { RULE_TYPES } from '../../ec2/security-groups/security-group-rules';
import { parseIpv4Cidr } from '../components/cidr';
import { parseIpv6Cidr } from '../components/ipv6-cidr';
import type { NetworkAclRule } from './network-acls-api';

/** The highest number a rule can have; the final deny rule comes after it and shows "*". */
const MAX_RULE_NUMBER = 32_766;
const RULE_NUMBER_STEP = 100;
const MAX_PORT = 65_535;
const MAX_PROTOCOL_NUMBER = 255;
const MIN_ICMP_VALUE = -1;
const MAX_ICMP_VALUE = 255;
const ALL_PROTOCOLS = '-1';
const TCP = '6';
const UDP = '17';
const ICMP = '1';
const ICMPV6 = '58';
const ALL_LABEL = 'All';
const FINAL_RULE_LABEL = '*';

const PROTOCOL_NAMES: Readonly<Record<string, string>> = {
  [TCP]: 'TCP',
  [UDP]: 'UDP',
  [ICMP]: 'ICMP',
  [ICMPV6]: 'IPv6 ICMP',
};

export interface NetworkAclRuleType {
  id: string;
  label: string;
  /** null when the user types a protocol number. */
  protocol: string | null;
  /** A fixed range, a range or ICMP type to type, or none at all. */
  ports: readonly [number, number] | 'range' | 'icmp' | 'none';
}

const CUSTOM_TCP: NetworkAclRuleType = {
  id: 'custom-tcp',
  label: 'Custom TCP',
  protocol: TCP,
  ports: 'range',
};
const CUSTOM_UDP: NetworkAclRuleType = {
  id: 'custom-udp',
  label: 'Custom UDP',
  protocol: UDP,
  ports: 'range',
};
const CUSTOM_ICMP: NetworkAclRuleType = {
  id: 'custom-icmp',
  label: 'Custom ICMP - IPv4',
  protocol: ICMP,
  ports: 'icmp',
};
const CUSTOM_ICMPV6: NetworkAclRuleType = {
  id: 'custom-icmpv6',
  label: 'Custom ICMP - IPv6',
  protocol: ICMPV6,
  ports: 'icmp',
};
const CUSTOM_PROTOCOL: NetworkAclRuleType = {
  id: 'custom-protocol',
  label: 'Custom Protocol',
  protocol: null,
  ports: 'none',
};
const ALL_TRAFFIC: NetworkAclRuleType = {
  id: 'all-traffic',
  label: 'All traffic',
  protocol: ALL_PROTOCOLS,
  ports: 'none',
};

/** Security groups' named ports ("SSH", "HTTP"), written "HTTP (80)" on network ACLs. */
const NAMED_TYPES: NetworkAclRuleType[] = RULE_TYPES.flatMap(({ id, label, protocol, ports }) => {
  if (typeof ports === 'string') return [];
  const [from, to] = ports;
  return {
    id,
    label: from === to ? `${label} (${from})` : label,
    protocol: protocol === 'udp' ? UDP : TCP,
    ports: [from, to] as const,
  };
});

export const NETWORK_ACL_RULE_TYPES: readonly NetworkAclRuleType[] = [
  CUSTOM_TCP,
  CUSTOM_UDP,
  CUSTOM_ICMP,
  CUSTOM_ICMPV6,
  CUSTOM_PROTOCOL,
  ALL_TRAFFIC,
  ...NAMED_TYPES,
];

export function ruleTypeById(typeId: string): NetworkAclRuleType {
  return NETWORK_ACL_RULE_TYPES.find((type) => type.id === typeId) ?? CUSTOM_TCP;
}

function ruleTypeOf(rule: NetworkAclRule): NetworkAclRuleType {
  const named = NAMED_TYPES.find(
    ({ protocol, ports }) =>
      protocol === rule.protocol &&
      ports[0] === rule.portRange?.from &&
      ports[1] === rule.portRange?.to,
  );
  return (
    named ??
    [CUSTOM_TCP, CUSTOM_UDP, CUSTOM_ICMP, CUSTOM_ICMPV6, ALL_TRAFFIC].find(
      ({ protocol }) => protocol === rule.protocol,
    ) ??
    CUSTOM_PROTOCOL
  );
}

/** The deny rule every ACL ends with. It cannot be changed. */
export function isFinalRule(rule: NetworkAclRule): boolean {
  return rule.ruleNumber > MAX_RULE_NUMBER;
}

export function formatRuleNumber(rule: NetworkAclRule): string {
  return isFinalRule(rule) ? FINAL_RULE_LABEL : String(rule.ruleNumber);
}

export function formatRuleType(rule: NetworkAclRule): string {
  return ruleTypeOf(rule).label;
}

/** "TCP (6)", "All", or the bare number of a protocol without a name here. */
export function formatRuleProtocol(protocol: string): string {
  if (protocol === ALL_PROTOCOLS) return ALL_LABEL;
  const name = PROTOCOL_NAMES[protocol];
  return name ? `${name} (${protocol})` : protocol;
}

/** "80", "1024 - 65535", an ICMP type and code such as "8 / 0", or "All". */
export function formatRulePorts({ portRange, icmp }: NetworkAclRule): string {
  if (icmp) return icmp.type === MIN_ICMP_VALUE ? ALL_LABEL : `${icmp.type} / ${icmp.code}`;
  if (!portRange || (portRange.from === 0 && portRange.to === MAX_PORT)) return ALL_LABEL;
  if (portRange.from === portRange.to) return String(portRange.from);
  return `${portRange.from} - ${portRange.to}`;
}

export function formatRuleAction(rule: NetworkAclRule): string {
  return rule.action === 'allow' ? 'Allow' : 'Deny';
}

export function ruleCidr(rule: NetworkAclRule): string {
  return rule.cidrBlock ?? rule.ipv6CidrBlock ?? '';
}

/** One row of the rules editor. */
export interface NetworkAclRuleDraft {
  /** Keeps the rows apart while their numbers change. */
  key: number;
  ruleNumber: string;
  typeId: string;
  /** Used by "Custom Protocol" only. */
  protocol: string;
  /** A port, a range, or an ICMP type and code; used by the types that take one. */
  ports: string;
  cidr: string;
  action: NetworkAclRule['action'];
}

export interface NetworkAclRuleErrors {
  ruleNumber?: string;
  protocol?: string;
  ports?: string;
  cidr?: string;
}

function draftPorts({ portRange, icmp }: NetworkAclRule): string {
  if (icmp) return `${icmp.type}/${icmp.code}`;
  if (!portRange) return '';
  return portRange.from === portRange.to
    ? String(portRange.from)
    : `${portRange.from}-${portRange.to}`;
}

/** The editable rules as rows; the final deny rule is left out. */
export function toDrafts(rules: readonly NetworkAclRule[]): NetworkAclRuleDraft[] {
  return rules
    .filter((rule) => !isFinalRule(rule))
    .map((rule, index) => ({
      key: index,
      ruleNumber: String(rule.ruleNumber),
      typeId: ruleTypeOf(rule).id,
      protocol: rule.protocol,
      ports: draftPorts(rule),
      cidr: ruleCidr(rule),
      action: rule.action,
    }));
}

/** A new row, numbered after the highest rule in steps of 100 as the console suggests. */
export function newDraft(drafts: readonly NetworkAclRuleDraft[]): NetworkAclRuleDraft {
  const highest = Math.max(0, ...drafts.map((draft) => Number(draft.ruleNumber) || 0));
  const next = (Math.floor(highest / RULE_NUMBER_STEP) + 1) * RULE_NUMBER_STEP;
  return {
    key: Math.max(-1, ...drafts.map((draft) => draft.key)) + 1,
    ruleNumber: next <= MAX_RULE_NUMBER ? String(next) : '',
    typeId: CUSTOM_TCP.id,
    protocol: '',
    ports: '',
    cidr: '0.0.0.0/0',
    action: 'allow',
  };
}

function parseWholeNumber(text: string, minimum: number, maximum: number): number | null {
  if (!/^-?\d+$/.test(text.trim())) return null;
  const value = Number(text);
  return value >= minimum && value <= maximum ? value : null;
}

function parsePortRange(text: string): NetworkAclRule['portRange'] {
  const [fromText = '', toText = fromText, ...rest] = text.split('-');
  const from = parseWholeNumber(fromText, 0, MAX_PORT);
  const to = parseWholeNumber(toText, 0, MAX_PORT);
  if (rest.length > 0 || from === null || to === null || from > to) return null;
  return { from, to };
}

function parseIcmp(text: string): NetworkAclRule['icmp'] {
  const [typeText = '', codeText = '', ...rest] = text.split('/');
  const type = parseWholeNumber(typeText, MIN_ICMP_VALUE, MAX_ICMP_VALUE);
  const code = parseWholeNumber(codeText, MIN_ICMP_VALUE, MAX_ICMP_VALUE);
  return rest.length > 0 || type === null || code === null ? null : { type, code };
}

function portsError({ ports }: NetworkAclRuleType, text: string): string | undefined {
  if (ports === 'range' && !parsePortRange(text)) {
    return `Enter a port from 0 to ${MAX_PORT} or a range such as 1024-${MAX_PORT}.`;
  }
  if (ports === 'icmp' && !parseIcmp(text)) {
    return 'Enter an ICMP type and code from -1 to 255, such as 8/0.';
  }
  return undefined;
}

function ruleNumberError(
  draft: NetworkAclRuleDraft,
  drafts: readonly NetworkAclRuleDraft[],
): string | undefined {
  const ruleNumber = parseWholeNumber(draft.ruleNumber, 1, MAX_RULE_NUMBER);
  if (ruleNumber === null) return `Enter a whole number from 1 to ${MAX_RULE_NUMBER}.`;
  const isTaken = drafts.some(
    (other) => other.key !== draft.key && Number(other.ruleNumber) === ruleNumber,
  );
  return isTaken ? 'Another rule uses this number.' : undefined;
}

function protocolError(type: NetworkAclRuleType, text: string): string | undefined {
  if (type.protocol !== null) return undefined;
  const protocol = parseWholeNumber(text, 0, MAX_PROTOCOL_NUMBER);
  if (protocol === null) return `Enter a protocol number from 0 to ${MAX_PROTOCOL_NUMBER}.`;
  // These need ports or an ICMP type, which only their own rule types take
  const ownType = [CUSTOM_TCP, CUSTOM_UDP, CUSTOM_ICMP, CUSTOM_ICMPV6].find(
    (candidate) => candidate.protocol === String(protocol),
  );
  return ownType && `Choose the type ${ownType.label} for this protocol.`;
}

export function validateDraft(
  draft: NetworkAclRuleDraft,
  drafts: readonly NetworkAclRuleDraft[],
): NetworkAclRuleErrors {
  const type = ruleTypeById(draft.typeId);
  return {
    ruleNumber: ruleNumberError(draft, drafts),
    protocol: protocolError(type, draft.protocol),
    ports: portsError(type, draft.ports),
    cidr:
      parseIpv4Cidr(draft.cidr) || parseIpv6Cidr(draft.cidr)
        ? undefined
        : 'Enter an IPv4 or IPv6 CIDR block such as 10.0.0.0/16.',
  };
}

export function isDraftValid(errors: NetworkAclRuleErrors): boolean {
  return Object.values(errors).every((error) => error === undefined);
}

/** The rule a valid row describes. */
export function toRule(draft: NetworkAclRuleDraft): NetworkAclRule {
  const type = ruleTypeById(draft.typeId);
  const cidr = draft.cidr.trim();
  const isIpv4 = parseIpv4Cidr(cidr) !== null;
  let portRange: NetworkAclRule['portRange'] = null;
  if (type.ports === 'range') portRange = parsePortRange(draft.ports);
  else if (typeof type.ports !== 'string') portRange = { from: type.ports[0], to: type.ports[1] };
  return {
    ruleNumber: Number(draft.ruleNumber),
    protocol: type.protocol ?? String(Number(draft.protocol)),
    action: draft.action,
    cidrBlock: isIpv4 ? cidr : null,
    ipv6CidrBlock: isIpv4 ? null : cidr,
    portRange,
    icmp: type.ports === 'icmp' ? parseIcmp(draft.ports) : null,
  };
}
