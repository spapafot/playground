/** Mirrors of the DTOs of /api/ec2/network-interfaces. */
import type { Ec2Tag } from '../shared/ec2-shared-types';

export type CreatableInterfaceType = 'interface' | 'efa' | 'efa-only';

export interface NetworkInterfaceGroup {
  groupId: string;
  groupName: string;
}

export interface NetworkInterfaceAttachment {
  attachmentId: string;
  instanceId: string | null;
  deviceIndex: number | null;
  status: string | null;
  deleteOnTermination: boolean;
  attachTime: string | null;
}

export interface NetworkInterfaceSummary {
  networkInterfaceId: string;
  /** The "Name" tag, or null. */
  name: string | null;
  description: string;
  interfaceType: string | null;
  status: string | null;
  subnetId: string | null;
  vpcId: string | null;
  availabilityZone: string | null;
  groups: NetworkInterfaceGroup[];
  attachment: NetworkInterfaceAttachment | null;
  macAddress: string | null;
  privateIpAddress: string | null;
  privateDnsName: string | null;
  secondaryPrivateIpAddresses: string[];
  publicIp: string | null;
  publicDnsName: string | null;
  allocationId: string | null;
  associationId: string | null;
  ipv6Addresses: string[];
  ownerId: string | null;
  requesterManaged: boolean;
  sourceDestCheck: boolean;
  tags: Ec2Tag[];
}

/** An instance as the attach and associate forms offer it. */
export interface InstanceOption {
  instanceId: string;
  name: string | null;
  state: string | null;
  instanceType: string | null;
  availabilityZone: string | null;
  vpcId: string | null;
  /** The private addresses of the primary network interface, primary first. */
  privateIpAddresses: string[];
}

export interface CreateNetworkInterfaceInput {
  subnetId: string;
  description?: string;
  interfaceType: CreatableInterfaceType;
  privateIpAddress?: string;
  groupIds: string[];
  tags: Ec2Tag[];
}

/** Every list and count of one "Manage IP addresses" change; the API applies all or none. */
export interface IpAddressChange {
  unassignIpv4: string[];
  assignIpv4: string[];
  assignIpv4Count: number;
  assignIpv6: string[];
  assignIpv6Count: number;
  allowReassignment: boolean;
}

/** One attribute per request. */
export type NetworkInterfaceChange =
  | { description: string }
  | { sourceDestCheck: boolean }
  | { groupIds: string[] }
  | { deleteOnTermination: boolean };
