import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';

/** Mirrors of the DTOs of /api/vpc/vpcs and the internet gateway calls this area makes. */

export interface VpcEncryptionControlSummary {
  id: string;
  /** "monitor" or "enforce". */
  mode: string | null;
  state: string | null;
}

export interface VpcIpv4CidrBlock {
  associationId: string;
  cidrBlock: string;
  /** "associating" or "associated". */
  state: string | null;
  isPrimary: boolean;
}

export interface VpcIpv6CidrBlock {
  associationId: string;
  cidrBlock: string;
  state: string | null;
  networkBorderGroup: string | null;
  pool: string | null;
}

export interface VpcSummary {
  vpcId: string;
  name: string | null;
  state: string | null;
  cidrBlock: string | null;
  /** The primary block first. */
  ipv4CidrBlocks: VpcIpv4CidrBlock[];
  ipv6CidrBlocks: VpcIpv6CidrBlock[];
  dhcpOptionsId: string | null;
  mainRouteTableId: string | null;
  mainNetworkAclId: string | null;
  tenancy: string | null;
  isDefault: boolean;
  ownerId: string | null;
  blockPublicAccess: string | null;
  encryptionControl: VpcEncryptionControlSummary | null;
  tags: Ec2Tag[];
}

export interface VpcDetail extends VpcSummary {
  dnsResolution: boolean | null;
  dnsHostnames: boolean | null;
  networkAddressUsageMetrics: boolean | null;
}

export interface ResourceMapSubnet {
  subnetId: string;
  name: string | null;
  availabilityZone: string | null;
  availabilityZoneId: string | null;
  cidrBlock: string | null;
  routeTableId: string | null;
  explicitRouteTable: boolean;
}

export interface ResourceMapRouteTable {
  routeTableId: string;
  name: string | null;
  main: boolean;
  routeCount: number;
  connectionIds: string[];
}

export type ResourceMapConnectionType =
  | 'internet-gateway'
  | 'egress-only-internet-gateway'
  | 'carrier-gateway'
  | 'nat-gateway'
  | 'virtual-private-gateway'
  | 'transit-gateway'
  | 'peering-connection'
  | 'vpc-endpoint';

export interface ResourceMapConnection {
  id: string;
  name: string | null;
  type: ResourceMapConnectionType;
  state: string | null;
  serviceName: string | null;
}

/** What Delete VPC removes besides the map's resources. */
export interface ResourceMapOtherResources {
  securityGroups: number;
  /** Network ACLs other than the default one. */
  networkAcls: number;
  encryptionControls: number;
  instanceConnectEndpoints: number;
  flowLogs: number;
}

export interface VpcResourceMap {
  vpcId: string;
  subnets: ResourceMapSubnet[];
  routeTables: ResourceMapRouteTable[];
  connections: ResourceMapConnection[];
  otherResources: ResourceMapOtherResources;
  /** Why Delete VPC refuses, as sentences that name what the user has to remove first. */
  deletionBlockers: string[];
}

/** An IPv6 block is always Amazon-provided, so it takes no CIDR. */
export type AddVpcCidrBlockInput = { ipVersion: 'ipv4'; cidrBlock: string } | { ipVersion: 'ipv6' };

export interface AddedCidrBlock {
  associationId: string;
  cidrBlock: string;
}

export interface VpcSettingsInput {
  dnsResolution?: boolean;
  dnsHostnames?: boolean;
  networkAddressUsageMetrics?: boolean;
  /** A DHCP option set's ID, or "default" for none. */
  dhcpOptionsId?: string;
}

/** GET /api/vpc/internet-gateways, which the Internet gateways area serves. */
export interface InternetGatewayOption {
  internetGatewayId: string;
  name: string | null;
  state: 'attached' | 'detached';
  vpcId: string | null;
  ownerId: string | null;
  tags: Ec2Tag[];
}
