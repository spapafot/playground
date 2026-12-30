import type { RecordType } from '../route53-types';

/** The types that a form offers, in the order of the console. Route 53 makes the SOA itself. */
export const RECORD_TYPE_DESCRIPTIONS: readonly [RecordType, string][] = [
  ['A', 'Routes traffic to an IPv4 address and some AWS resources'],
  ['AAAA', 'Routes traffic to an IPv6 address and some AWS resources'],
  ['CNAME', 'Routes traffic to another domain name and to some AWS resources'],
  ['MX', 'Specifies mail servers'],
  ['TXT', 'Used to verify email senders and for application-specific values'],
  ['PTR', 'Maps an IP address to a domain name'],
  ['SRV', 'Application-specific values that identify servers'],
  ['SPF', 'Not recommended'],
  ['NAPTR', 'Used by DDDS applications'],
  ['CAA', 'Restricts CAs that can create SSL/TLS certificates for the domain'],
  ['NS', 'Name servers for a hosted zone'],
  ['DS', 'Delegation Signer, used to establish a chain of trust for DNSSEC'],
  [
    'TLSA',
    'Associates a TLS server certificate or public key with the domain name. DNSSEC required.',
  ],
  ['SSHFP', 'Specifies the SSH key fingerprint and algorithm. DNSSEC required.'],
  [
    'HTTPS',
    'Provides connection optimization details like protocols, ports, and endpoints for efficient client-service communication.',
  ],
  ['SVCB', 'Delivers extensible configuration information for accessing service endpoints.'],
];

/** "A - Routes traffic to an IPv4 address and some AWS resources" */
export function recordTypeLabel(type: RecordType): string {
  const description = RECORD_TYPE_DESCRIPTIONS.find(([name]) => name === type)?.[1];
  return description ? `${type} - ${description}` : type;
}
