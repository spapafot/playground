import { parseIpv4Address } from '../components/cidr';
import { parseIpv6Address } from '../components/ipv6-cidr';
import type { CreateDhcpOptionSetInput } from './dhcp-option-sets-api';

/** The form's texts. Several servers are separated by commas. */
export interface DhcpOptionSetDraft {
  domainName: string;
  domainNameServers: string;
  ipv6PreferredLeaseTime: string;
  ntpServers: string;
  netbiosNameServers: string;
  /** Empty for no node type. */
  netbiosNodeType: string;
}

export type DhcpOptionSetErrors = Partial<Record<keyof DhcpOptionSetDraft, string>>;

export const EMPTY_DHCP_DRAFT: DhcpOptionSetDraft = {
  domainName: '',
  domainNameServers: '',
  ipv6PreferredLeaseTime: '',
  ntpServers: '',
  netbiosNameServers: '',
  netbiosNodeType: '',
};

/** The name servers of the VPC itself. */
export const AMAZON_PROVIDED_DNS = 'AmazonProvidedDNS';
export const NO_OPTION_ERROR = 'Enter at least one DHCP option.';
const MAX_SERVERS = 4;
const MIN_LEASE_SECONDS = 140;
const MAX_LEASE_SECONDS = 2_147_483_647;
const DOMAIN_NAME_PATTERN =
  /^(?=.{1,253}$)[a-z\d]([a-z\d-]*[a-z\d])?(\.[a-z\d]([a-z\d-]*[a-z\d])?)*$/i;

function toServers(text: string): string[] {
  return text
    .split(',')
    .map((server) => server.trim())
    .filter(Boolean);
}

function serversError(
  text: string,
  isServer: (server: string) => boolean,
  expected: string,
): string | undefined {
  const servers = toServers(text);
  if (servers.length > MAX_SERVERS) return `Enter up to ${MAX_SERVERS} servers.`;
  const invalid = servers.find((server) => !isServer(server));
  return invalid === undefined ? undefined : `"${invalid}" is not ${expected}.`;
}

function isIpAddress(text: string): boolean {
  return parseIpv4Address(text) !== null || parseIpv6Address(text) !== null;
}

function leaseTimeError(text: string): string | undefined {
  if (!text) return undefined;
  const seconds = Number(text);
  const isInRange = seconds >= MIN_LEASE_SECONDS && seconds <= MAX_LEASE_SECONDS;
  return Number.isInteger(seconds) && isInRange
    ? undefined
    : `Enter a number of seconds from ${MIN_LEASE_SECONDS} to ${MAX_LEASE_SECONDS}.`;
}

export function hasAnyOption(draft: DhcpOptionSetDraft): boolean {
  return Object.values(draft).some((text: string) => text.trim() !== '');
}

export function validateDhcpOptionSet(draft: DhcpOptionSetDraft): DhcpOptionSetErrors {
  const domainName = draft.domainName.trim();
  return {
    domainName:
      domainName && !DOMAIN_NAME_PATTERN.test(domainName)
        ? 'Enter a domain name such as example.com.'
        : undefined,
    domainNameServers: serversError(
      draft.domainNameServers,
      (server) => server === AMAZON_PROVIDED_DNS || isIpAddress(server),
      `an IP address or ${AMAZON_PROVIDED_DNS}`,
    ),
    ipv6PreferredLeaseTime: leaseTimeError(draft.ipv6PreferredLeaseTime.trim()),
    ntpServers: serversError(draft.ntpServers, isIpAddress, 'an IP address'),
    netbiosNameServers: serversError(
      draft.netbiosNameServers,
      (server) => parseIpv4Address(server) !== null,
      'an IPv4 address',
    ),
  };
}

/** Call it with a valid draft only. */
export function toDhcpOptionSetInput(
  draft: DhcpOptionSetDraft,
): Omit<CreateDhcpOptionSetInput, 'name' | 'tags'> {
  return {
    domainName: draft.domainName.trim() || undefined,
    domainNameServers: toServers(draft.domainNameServers),
    ntpServers: toServers(draft.ntpServers),
    netbiosNameServers: toServers(draft.netbiosNameServers),
    netbiosNodeType: Number(draft.netbiosNodeType) || undefined,
    ipv6PreferredLeaseTime: Number(draft.ipv6PreferredLeaseTime) || undefined,
  };
}
