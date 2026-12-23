import type { DhcpOptionSetSummary } from './dhcp-option-sets-api';

export function createDhcpOptionSet(
  overrides: Partial<DhcpOptionSetSummary> = {},
): DhcpOptionSetSummary {
  return {
    dhcpOptionsId: 'dopt-0aaa',
    name: 'office-dns',
    ownerId: '000000000000',
    domainName: 'example.com',
    domainNameServers: ['10.0.0.2', 'AmazonProvidedDNS'],
    ntpServers: [],
    netbiosNameServers: [],
    netbiosNodeType: null,
    ipv6PreferredLeaseTime: null,
    tags: [],
    ...overrides,
  };
}
