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
  enaExpress: boolean;
  enaExpressUdp: boolean;
  /** null while the interface has the default number of the instance type. */
  enaQueueCount: number | null;
}

/** Seconds until EC2 forgets an idle connection; null while the default applies. */
export interface IdleTimeouts {
  tcpEstablished: number | null;
  udpStream: number | null;
  udp: number | null;
}

/** Prefixes that EC2 picks from the subnet, or named ones. */
export type PrefixAssignment = { count: number } | { prefixes: string[] };

/** IPv6 addresses for a new interface: a number that EC2 picks, or the ones the user names. */
export type AddressAssignment = { count: number } | { addresses: string[] };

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
  publicHostnameType: string | null;
  allocationId: string | null;
  associationId: string | null;
  ipv6Addresses: string[];
  ipv4Prefixes: string[];
  ipv6Prefixes: string[];
  idleTimeouts: IdleTimeouts;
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
  ipv6Addresses?: AddressAssignment;
  ipv4Prefixes?: PrefixAssignment;
  ipv6Prefixes?: PrefixAssignment;
  /** The timeouts that differ from the defaults. */
  idleTimeouts?: Partial<Record<keyof IdleTimeouts, number>>;
  groupIds: string[];
  tags: Ec2Tag[];
}

/** Every list and count of one "Manage IP addresses" change; the API applies all or none. */
export interface IpAddressChange {
  unassignIpv4: string[];
  assignIpv4: string[];
  assignIpv4Count: number;
  unassignIpv6: string[];
  assignIpv6: string[];
  assignIpv6Count: number;
  allowReassignment: boolean;
}

/** The IPv6 prefixes to take away and to add; the API applies all or none. */
export interface Ipv6PrefixChange {
  unassign: string[];
  assign?: PrefixAssignment;
}

export interface DetachInput {
  attachmentId: string;
  force: boolean;
}

/** One attribute per request. */
export type NetworkInterfaceChange =
  | { description: string }
  | { sourceDestCheck: boolean }
  /** loadedGroupIds are the groups the dialog opened with: groups added elsewhere stay. */
  | { groupIds: string[]; loadedGroupIds: string[] }
  | { deleteOnTermination: boolean }
  | { idleTimeouts: Partial<Record<keyof IdleTimeouts, number>> }
  | { enaExpress: { enabled: boolean; udpEnabled: boolean } }
  | { enaQueueCount: number | null }
  | { publicHostnameType: string };
