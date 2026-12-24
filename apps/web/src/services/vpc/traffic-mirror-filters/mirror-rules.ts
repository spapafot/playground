import { parseIpv4Cidr } from '../components/cidr';
import { isDescriptionValid } from '../components/DescriptionField';
import { parseIpv6Cidr } from '../components/ipv6-cidr';
import {
  formatProtocolNumber,
  ICMP,
  ICMPV6,
  parsePortRange,
  parseWholeNumber,
  PORT_RANGE_ERROR,
  type PortRange,
  TCP,
  UDP,
} from '../components/rule-values';
import type { MirrorRule, MirrorRuleAction, MirrorRuleSettings } from './filters-api';

const MAX_RULE_NUMBER = 32_766;
const RULE_NUMBER_STEP = 100;
const MAX_PROTOCOL_NUMBER = 255;
const ALL_PROTOCOLS = 'all';
const ALL_PROTOCOLS_LABEL = 'All protocols';
const CIDR_ERROR = 'Enter an IPv4 or IPv6 CIDR block such as 10.0.0.0/16.';
const MISSING_VALUE = '-';

export const CUSTOM_PROTOCOL = 'custom';
export const PROTOCOL_OPTIONS = [
  { value: ALL_PROTOCOLS, label: ALL_PROTOCOLS_LABEL },
  ...[TCP, UDP, ICMP, ICMPV6].map((protocol) => ({
    value: protocol,
    label: formatProtocolNumber(protocol),
  })),
  { value: CUSTOM_PROTOCOL, label: 'Custom protocol' },
];

/** The fields of one rule, as typed. */
export interface MirrorRuleDraft {
  /** Keeps the rules of a form apart while their numbers change. */
  key: number;
  ruleNumber: string;
  ruleAction: MirrorRuleAction;
  /** The value of one of PROTOCOL_OPTIONS. */
  protocol: string;
  /** Used by "Custom protocol" only. */
  protocolNumber: string;
  /** Used by TCP and UDP only; empty for all ports. */
  sourcePorts: string;
  destinationPorts: string;
  sourceCidr: string;
  destinationCidr: string;
  description: string;
}

export type MirrorRuleErrors = Partial<
  Record<
    | 'ruleNumber'
    | 'protocolNumber'
    | 'sourcePorts'
    | 'destinationPorts'
    | 'sourceCidr'
    | 'destinationCidr',
    string
  >
>;

/** Only these protocols have ports. */
export function hasPorts(protocol: string): boolean {
  return protocol === TCP || protocol === UDP;
}

export function formatMirrorProtocol(protocol: number | null): string {
  return protocol === null ? ALL_PROTOCOLS_LABEL : formatProtocolNumber(String(protocol));
}

/** "443", "1024-65535" or "-" for all ports. */
export function formatPorts(range: PortRange | null): string {
  if (range === null) return MISSING_VALUE;
  return range.from === range.to ? String(range.from) : `${range.from}-${range.to}`;
}

/** A new rule, numbered after the highest one in steps of 100. */
export function newRuleDraft(takenNumbers: readonly number[], key = 0): MirrorRuleDraft {
  const next = (Math.floor(Math.max(0, ...takenNumbers) / RULE_NUMBER_STEP) + 1) * RULE_NUMBER_STEP;
  return {
    key,
    ruleNumber: next <= MAX_RULE_NUMBER ? String(next) : '',
    ruleAction: 'accept',
    protocol: ALL_PROTOCOLS,
    protocolNumber: '',
    sourcePorts: '',
    destinationPorts: '',
    sourceCidr: '0.0.0.0/0',
    destinationCidr: '0.0.0.0/0',
    description: '',
  };
}

function draftProtocol(
  protocol: number | null,
): Pick<MirrorRuleDraft, 'protocol' | 'protocolNumber'> {
  if (protocol === null) return { protocol: ALL_PROTOCOLS, protocolNumber: '' };
  const isListed = PROTOCOL_OPTIONS.some(({ value }) => value === String(protocol));
  return isListed
    ? { protocol: String(protocol), protocolNumber: '' }
    : { protocol: CUSTOM_PROTOCOL, protocolNumber: String(protocol) };
}

export function toRuleDraft(rule: MirrorRule): MirrorRuleDraft {
  const draftPorts = (range: PortRange | null) => (range === null ? '' : formatPorts(range));
  return {
    key: 0,
    ruleNumber: String(rule.ruleNumber ?? ''),
    ruleAction: rule.ruleAction === 'reject' ? 'reject' : 'accept',
    ...draftProtocol(rule.protocol),
    sourcePorts: draftPorts(rule.sourcePortRange),
    destinationPorts: draftPorts(rule.destinationPortRange),
    sourceCidr: rule.sourceCidrBlock ?? '',
    destinationCidr: rule.destinationCidrBlock ?? '',
    description: rule.description ?? '',
  };
}

function ruleNumberError(text: string, takenNumbers: readonly number[]): string | undefined {
  const ruleNumber = parseWholeNumber(text, 1, MAX_RULE_NUMBER);
  if (ruleNumber === null) return `Enter a whole number from 1 to ${MAX_RULE_NUMBER}.`;
  return takenNumbers.includes(ruleNumber) ? 'Another rule uses this number.' : undefined;
}

function portsError({ protocol }: MirrorRuleDraft, text: string): string | undefined {
  const isIgnored = !hasPorts(protocol) || text.trim() === '';
  return isIgnored || parsePortRange(text) ? undefined : PORT_RANGE_ERROR;
}

function cidrErrors({ sourceCidr, destinationCidr }: MirrorRuleDraft): MirrorRuleErrors {
  const isIpv4 = (cidr: string) => parseIpv4Cidr(cidr) !== null;
  const isCidr = (cidr: string) => isIpv4(cidr) || parseIpv6Cidr(cidr) !== null;
  const errors: MirrorRuleErrors = {
    sourceCidr: isCidr(sourceCidr) ? undefined : CIDR_ERROR,
    destinationCidr: isCidr(destinationCidr) ? undefined : CIDR_ERROR,
  };
  if (errors.sourceCidr || errors.destinationCidr) return errors;
  return isIpv4(sourceCidr) === isIpv4(destinationCidr)
    ? {}
    : { destinationCidr: 'The source and the destination must both be IPv4 or both be IPv6.' };
}

/** `takenNumbers` are the numbers of the other rules in the same direction. */
export function validateRuleDraft(
  draft: MirrorRuleDraft,
  takenNumbers: readonly number[],
): MirrorRuleErrors {
  const isProtocolInvalid =
    draft.protocol === CUSTOM_PROTOCOL &&
    parseWholeNumber(draft.protocolNumber, 0, MAX_PROTOCOL_NUMBER) === null;
  return {
    ruleNumber: ruleNumberError(draft.ruleNumber, takenNumbers),
    protocolNumber: isProtocolInvalid
      ? `Enter a protocol number from 0 to ${MAX_PROTOCOL_NUMBER}.`
      : undefined,
    sourcePorts: portsError(draft, draft.sourcePorts),
    destinationPorts: portsError(draft, draft.destinationPorts),
    ...cidrErrors(draft),
  };
}

function toProtocol({ protocol, protocolNumber }: MirrorRuleDraft): number | null {
  if (protocol === ALL_PROTOCOLS) return null;
  return Number(protocol === CUSTOM_PROTOCOL ? protocolNumber : protocol);
}

/** The rule a draft describes, or null while one of its fields is invalid. */
export function toRuleSettings(
  draft: MirrorRuleDraft,
  takenNumbers: readonly number[],
): MirrorRuleSettings | null {
  const errors = Object.values(validateRuleDraft(draft, takenNumbers));
  if (errors.some((error) => error !== undefined) || !isDescriptionValid(draft.description)) {
    return null;
  }
  const toPorts = (text: string) => (hasPorts(draft.protocol) ? parsePortRange(text) : null);
  return {
    ruleNumber: Number(draft.ruleNumber),
    ruleAction: draft.ruleAction,
    protocol: toProtocol(draft),
    sourcePortRange: toPorts(draft.sourcePorts),
    destinationPortRange: toPorts(draft.destinationPorts),
    sourceCidrBlock: draft.sourceCidr.trim(),
    destinationCidrBlock: draft.destinationCidr.trim(),
    description: draft.description.trim() || null,
  };
}

/** The numbers of a form's other rules. */
export function otherNumbers(drafts: readonly MirrorRuleDraft[], key: number): number[] {
  return drafts.filter((draft) => draft.key !== key).map((draft) => Number(draft.ruleNumber));
}

/** The rules of a form, or null while one of them is invalid. */
export function toRules(drafts: readonly MirrorRuleDraft[]): MirrorRuleSettings[] | null {
  const rules = drafts.map((draft) => toRuleSettings(draft, otherNumbers(drafts, draft.key)));
  return rules.every((rule) => rule !== null) ? rules : null;
}
