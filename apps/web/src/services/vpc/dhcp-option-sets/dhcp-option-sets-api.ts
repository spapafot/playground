import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import { createResourceApi } from '../resource-api';

/** Mirrors DhcpOptionSetSummary of /api/vpc/dhcp-option-sets. */
export interface DhcpOptionSetSummary {
  dhcpOptionsId: string;
  name: string | null;
  ownerId: string | null;
  domainName: string | null;
  domainNameServers: string[];
  ntpServers: string[];
  netbiosNameServers: string[];
  netbiosNodeType: number | null;
  /** Seconds. */
  ipv6PreferredLeaseTime: number | null;
  tags: Ec2Tag[];
}

export interface CreateDhcpOptionSetInput {
  name?: string;
  domainName?: string;
  domainNameServers: string[];
  ntpServers: string[];
  netbiosNameServers: string[];
  netbiosNodeType?: number;
  ipv6PreferredLeaseTime?: number;
  tags: Ec2Tag[];
}

export const dhcpOptionSetsApi = createResourceApi<DhcpOptionSetSummary, CreateDhcpOptionSetInput>({
  segment: 'dhcp-option-sets',
  singular: 'dhcpOptionSet',
  plural: 'dhcpOptionSets',
});
