import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';

/** Mirrors of the DTOs of /api/vpc/vpcs and the internet gateway calls this area makes. */

export interface VpcEncryptionControlSummary {
  id: string;
  /** "monitor" or "enforce". */
  mode: string | null;
  state: string | null;
}

export interface VpcIpv6CidrBlock {
  cidrBlock: string;
  networkBorderGroup: string | null;
  pool: string | null;
}

export interface VpcSummary {
  vpcId: string;
  name: string | null;
  state: string | null;
  cidrBlock: string | null;
  ipv4CidrBlocks: string[];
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

export type ResourceMapConnectionType = 'internet-gateway' | 'nat-gateway' | 'vpc-endpoint';

export interface ResourceMapConnection {
  id: string;
  name: string | null;
  type: ResourceMapConnectionType;
  state: string | null;
  serviceName: string | null;
}

export interface VpcResourceMap {
  vpcId: string;
  subnets: ResourceMapSubnet[];
  routeTables: ResourceMapRouteTable[];
  connections: ResourceMapConnection[];
  otherResources: { securityGroups: number; instances: number; networkInterfaces: number };
}

export interface VpcSettingsInput {
  dnsResolution?: boolean;
  dnsHostnames?: boolean;
  networkAddressUsageMetrics?: boolean;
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
