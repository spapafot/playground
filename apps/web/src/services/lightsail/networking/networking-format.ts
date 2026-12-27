import { EMPTY_VALUE } from '../../../config';
import { formatPrice, formatTransfer } from '../lightsail-format';
import type { DistributionPlan } from '../lightsail-types';
import { originIpAddressTypeOption } from './distribution-origin';
import type { DistributionOrigin } from './networking-types';

export const DEFAULT_STATIC_IP_PREFIX = 'StaticIp-';
export const DEFAULT_LOAD_BALANCER_PREFIX = 'LoadBalancer-';
export const DEFAULT_DISTRIBUTION_PREFIX = 'Distribution-';
export const DEFAULT_CERTIFICATE_PREFIX = 'Certificate-';

const MIN_PORT = 1;
const MAX_PORT = 65_535;
const MAX_HEALTH_CHECK_PATH_LENGTH = 1024;
const MAX_DOMAIN_NAME_LENGTH = 253;
/** A certificate covers the primary domain plus at most 9 alternative names (AWS's rule). */
export const MAX_ALTERNATIVE_NAMES = 9;
export const MIN_COOKIE_DURATION_SECONDS = 1;
export const MAX_COOKIE_DURATION_SECONDS = 604_800;

// The same rule as the API's DOMAIN_NAME_PATTERN: two or more labels, an optional "*." first
const DOMAIN_NAME_PATTERN =
  /^(\*\.)?([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/i;
const DIGITS_PATTERN = /^\d+$/;

const ORIGIN_TYPE_LABELS: Record<string, string> = {
  Instance: 'Instance',
  Bucket: 'Bucket',
  LoadBalancer: 'Load balancer',
  ContainerService: 'Container service',
};

const PROTOCOL_POLICY_LABELS: Record<string, string> = {
  'http-only': 'HTTP only',
  'https-only': 'HTTPS only',
};

const IP_ADDRESS_TYPE_LABELS: Record<string, string> = {
  dualstack: 'Dual-stack',
  ipv4: 'IPv4',
  ipv6: 'IPv6',
};

/** "StaticIp-1", or the first "<prefix><n>" no resource uses, as the console's defaults. */
export function firstFreeName(prefix: string, existingNames: readonly string[]): string {
  const taken = new Set(existingNames);
  let number = 1;
  while (taken.has(`${prefix}${number}`)) number += 1;
  return `${prefix}${number}`;
}

/** A whole port number from 1 to 65535 typed in a field, or null. */
export function parsePort(text: string): number | null {
  const trimmed = text.trim();
  if (!DIGITS_PATTERN.test(trimmed)) return null;
  const port = Number(trimmed);
  return port >= MIN_PORT && port <= MAX_PORT ? port : null;
}

export function portError(text: string): string | null {
  return parsePort(text) === null ? 'Enter a port from 1 to 65535.' : null;
}

export function healthCheckPathError(path: string): string | null {
  if (!path.startsWith('/')) return 'Start the path with /.';
  if (/\s/.test(path)) return 'Use a path without spaces.';
  if (path.length > MAX_HEALTH_CHECK_PATH_LENGTH) {
    return `Use at most ${MAX_HEALTH_CHECK_PATH_LENGTH} characters.`;
  }
  return null;
}

export function domainNameError(domainName: string): string | null {
  const trimmed = domainName.trim();
  if (!trimmed) return 'Enter a domain name.';
  if (trimmed.length > MAX_DOMAIN_NAME_LENGTH || !DOMAIN_NAME_PATTERN.test(trimmed)) {
    return 'Enter a domain name such as example.com or www.example.com.';
  }
  return null;
}

/** "a.example.com, b.example.com" or one name per line, without empty entries. */
export function splitNames(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((name) => name.trim())
    .filter(Boolean);
}

export function alternativeNamesError(text: string, primaryDomain: string): string | null {
  const names = splitNames(text);
  if (names.length > MAX_ALTERNATIVE_NAMES) {
    return `Enter at most ${MAX_ALTERNATIVE_NAMES} alternative domain names.`;
  }
  const invalid = names.find((name) => domainNameError(name) !== null);
  if (invalid) return `${invalid} is not a domain name.`;
  const lowerCase = names.map((name) => name.toLowerCase());
  if (new Set(lowerCase).size !== names.length) return 'Enter each domain name once.';
  if (lowerCase.includes(primaryDomain.trim().toLowerCase())) {
    return 'The primary domain is already covered; leave it out here.';
  }
  return null;
}

export function cookieDurationError(text: string): string | null {
  const trimmed = text.trim();
  const seconds = Number(trimmed);
  if (
    !DIGITS_PATTERN.test(trimmed) ||
    seconds < MIN_COOKIE_DURATION_SECONDS ||
    seconds > MAX_COOKIE_DURATION_SECONDS
  ) {
    return 'Enter a number of seconds from 1 to 604800 (one week).';
  }
  return null;
}

/** "HTTP", "HTTP and HTTPS" (HTTP_HTTPS once a certificate is attached). */
export function formatProtocol(protocol: string | null): string {
  if (!protocol) return EMPTY_VALUE;
  return protocol === 'HTTP_HTTPS' ? 'HTTP and HTTPS' : protocol;
}

/** "80", "80, 443". */
export function formatPorts(ports: readonly number[]): string {
  return ports.length > 0 ? ports.join(', ') : EMPTY_VALUE;
}

export function formatOriginType(resourceType: string | null): string {
  if (!resourceType) return EMPTY_VALUE;
  return ORIGIN_TYPE_LABELS[resourceType] ?? resourceType;
}

export function formatProtocolPolicy(protocolPolicy: string | null): string {
  if (!protocolPolicy) return EMPTY_VALUE;
  return PROTOCOL_POLICY_LABELS[protocolPolicy] ?? protocolPolicy;
}

/** "Instance, HTTP only, IPv4-only": what kind of origin it is and how it is reached. */
export function describeOrigin(origin: DistributionOrigin): string {
  const parts = [formatOriginType(origin.resourceType)];
  if (origin.protocolPolicy) parts.push(formatProtocolPolicy(origin.protocolPolicy));
  if (origin.resourceType === 'Instance') {
    parts.push(
      originIpAddressTypeOption(origin.ipAddressType)?.label ?? String(origin.ipAddressType),
    );
  }
  if (origin.isPrivateAccessEnabled) parts.push('private origin access');
  return parts.join(', ');
}

export function formatIpAddressType(ipAddressType: string | null): string {
  if (!ipAddressType) return EMPTY_VALUE;
  return IP_ADDRESS_TYPE_LABELS[ipAddressType] ?? ipAddressType;
}

/** "86,400 seconds (1 day)", "3,600 seconds (1 hour)", "90 seconds". */
export function formatCookieDuration(seconds: number | null): string {
  if (seconds === null) return EMPTY_VALUE;
  const text = `${seconds.toLocaleString('en-US')} ${seconds === 1 ? 'second' : 'seconds'}`;
  const units: [number, string][] = [
    [86_400, 'day'],
    [3600, 'hour'],
    [60, 'minute'],
  ];
  const whole = units.find(([size]) => seconds >= size && seconds % size === 0);
  if (!whole) return text;
  const count = seconds / whole[0];
  return `${text} (${count} ${whole[1]}${count === 1 ? '' : 's'})`;
}

/** A distribution plan as the plan tiles and the summary show it: "$2.50 USD per month". */
export function formatDistributionPrice(plan: DistributionPlan): string {
  return `${formatPrice(plan.price)} USD per month`;
}

/** "50 GB transfer per month". */
export function formatDistributionTransfer(plan: DistributionPlan): string {
  return `${formatTransfer(plan.transferPerMonthInGb)} transfer per month`;
}

/** The plan of a distribution: "$2.50 USD per month, 50 GB transfer", or the bundle id. */
export function formatDistributionPlan(
  plan: DistributionPlan | undefined,
  bundleId: string | null,
): string {
  if (!plan) return bundleId ?? EMPTY_VALUE;
  return `${formatDistributionPrice(plan)}, ${formatTransfer(plan.transferPerMonthInGb)} transfer`;
}

/** "1 instance", "2 instances". */
export function formatTargetCount(count: number): string {
  return `${count} ${count === 1 ? 'instance' : 'instances'}`;
}

/** "1 match", "2 matches" for the home-style filter. */
export function matchCountText(count: number): string {
  return `${count} ${count === 1 ? 'match' : 'matches'}`;
}
