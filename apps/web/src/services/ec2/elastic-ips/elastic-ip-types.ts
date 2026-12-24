/** Mirrors of the DTOs of /api/ec2/elastic-ips. */
import type { Ec2Tag } from '../shared/ec2-shared-types';

/** The offer to move an address to another account. */
export interface ElasticIpTransfer {
  accountId: string;
  /** "pending", "accepted" or "disabled". */
  status: string;
  /** ISO time until which the other account can accept. */
  expiresAt: string | null;
}

export interface ElasticIpSummary {
  allocationId: string;
  publicIp: string;
  /** The "Name" tag, or null. */
  name: string | null;
  domain: string | null;
  associationId: string | null;
  instanceId: string | null;
  networkInterfaceId: string | null;
  networkInterfaceOwnerId: string | null;
  privateIpAddress: string | null;
  networkBorderGroup: string | null;
  publicIpv4Pool: string | null;
  /** The domain name of the reverse DNS record, with the trailing dot EC2 adds. */
  reverseDnsRecord: string | null;
  /** "PENDING" while a change of the record is being applied. */
  reverseDnsUpdateStatus: string | null;
  transfer: ElasticIpTransfer | null;
  tags: Ec2Tag[];
}

export interface AllocateAddressInput {
  networkBorderGroup?: string;
  tags: Ec2Tag[];
}

/** Exactly one target: an instance or a network interface. */
export interface AssociateAddressInput {
  instanceId?: string;
  networkInterfaceId?: string;
  privateIpAddress?: string;
  allowReassociation: boolean;
}
