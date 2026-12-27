import { isIPv4, isIPv6 } from 'node:net';

// RFC 1035 limits: 63 characters per label, 253 for the whole name
const MAX_LABEL_LENGTH = 63;
const MAX_DOMAIN_NAME_LENGTH = 253;
const MAX_UINT16 = 65_535;
// A TXT record's value may hold several 255-character strings; Route 53 allows 4,000 in all
const MAX_TXT_LENGTH = 4000;

const LABEL_PATTERN = /^[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?$/i;
const MX_PATTERN = /^(\d{1,5}) (\S+)$/;
const SRV_PATTERN = /^(\d{1,5}) (\d{1,5}) (\d{1,5}) (\S+)$/;

/**
 * A host name with at least two labels (example.com). A trailing dot is accepted, as DNS tools
 * write fully qualified names that way; "_" is allowed for service labels such as _sip._tcp.
 */
export function isHostName(value: string): boolean {
  const name = value.endsWith('.') ? value.slice(0, -1) : value;
  if (name.length === 0 || name.length > MAX_DOMAIN_NAME_LENGTH) return false;
  const labels = name.split('.');
  return (
    labels.length >= 2 &&
    labels.every((label) => label.length <= MAX_LABEL_LENGTH && LABEL_PATTERN.test(label))
  );
}

// The emulator gives a container service an address with a port and a path, not a name of its own
const CONTAINER_SERVICE_ADDRESS_PATTERN =
  /^[a-z0-9.-]+(:\d{1,5})?\/lightsail-container-service\/[a-z0-9._/-]+$/i;

function isAliasTarget(value: string): boolean {
  return isHostName(value) || CONTAINER_SERVICE_ADDRESS_PATTERN.test(value);
}

function isPort(value: string): boolean {
  return Number(value) <= MAX_UINT16;
}

/**
 * Why a record's target is not valid for its type, or null when it is. The emulator stores any
 * target (an A record of "not-an-ip" is accepted), so Playground checks the formats AWS does:
 * A and AAAA take an IP address (or, as an alias, a resource's address), MX takes
 * "<priority> <mail server>", SRV takes "<priority> <weight> <port> <host>".
 */
export function domainEntryTargetIssue(
  type: string,
  target: string,
  isAlias: boolean,
): string | null {
  if (target.trim() === '') return 'Enter a value for the record.';
  if (isAlias) {
    if (type !== 'A' && type !== 'AAAA') return 'Only A and AAAA records can be aliases.';
    return isAliasTarget(target)
      ? null
      : 'An alias resolves to the address of a resource, such as a load balancer.';
  }
  switch (type) {
    case 'A':
      return isIPv4(target) ? null : 'An A record resolves to an IPv4 address, such as 192.0.2.10.';
    case 'AAAA':
      return isIPv6(target)
        ? null
        : 'An AAAA record resolves to an IPv6 address, such as 2001:db8::1.';
    case 'CNAME':
    case 'NS':
      return isHostName(target) ? null : `A ${type} record resolves to a domain name.`;
    case 'MX': {
      const match = MX_PATTERN.exec(target);
      return match && isPort(match[1] ?? '') && isHostName(match[2] ?? '')
        ? null
        : 'An MX record is "<priority> <mail server>", such as 10 mail.example.com.';
    }
    case 'SRV': {
      const match = SRV_PATTERN.exec(target);
      return match &&
        [match[1], match[2], match[3]].every((part) => isPort(part ?? '')) &&
        isHostName(match[4] ?? '')
        ? null
        : 'An SRV record is "<priority> <weight> <port> <host>", such as 1 10 5060 sip.example.com.';
    }
    case 'TXT':
      return target.length <= MAX_TXT_LENGTH
        ? null
        : `A TXT record holds at most ${MAX_TXT_LENGTH.toLocaleString('en-US')} characters.`;
    default:
      return `${type} is not a record type a DNS zone holds.`;
  }
}

/** A record name: the zone itself or a name under it, "*" allowed as the first label. */
export function isDomainEntryName(value: string): boolean {
  const name = value.startsWith('*.') ? value.slice(2) : value;
  return isHostName(name);
}

const ZONE_LABEL_PATTERN = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

/**
 * A DNS zone or certificate domain: at least two labels of letters, digits and hyphens. The
 * emulator refuses "*" labels, so wildcard certificates are not offered either.
 */
export function isZoneName(value: string): boolean {
  if (value.length === 0 || value.length > MAX_DOMAIN_NAME_LENGTH) return false;
  const labels = value.toLowerCase().split('.');
  return (
    labels.length >= 2 &&
    labels.every((label) => label.length <= MAX_LABEL_LENGTH && ZONE_LABEL_PATTERN.test(label))
  );
}
