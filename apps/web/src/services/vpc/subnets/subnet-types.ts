import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';

/** Mirrors SubnetSummary of GET /api/vpc/subnets. */
export interface SubnetSummary {
  subnetId: string;
  name: string | null;
  state: string | null;
  vpcId: string | null;
  vpcName: string | null;
  cidrBlock: string | null;
  ipv6CidrBlock: string | null;
  availableIpAddressCount: number | null;
  availabilityZone: string | null;
  availabilityZoneId: string | null;
  networkBorderGroup: string | null;
  /** The explicitly associated route table, or the VPC's main one. */
  routeTableId: string | null;
  routeTableName: string | null;
  routeTableExplicit: boolean;
  /** The route table routes some traffic to an internet gateway. */
  internetAccess: boolean;
  networkAclId: string | null;
  defaultForAz: boolean;
  mapPublicIpOnLaunch: boolean;
  assignIpv6AddressOnCreation: boolean;
  ipv6Native: boolean;
  enableDns64: boolean;
  /** "ip-name" or "resource-name". */
  hostnameType: string | null;
  enableResourceNameDnsARecord: boolean;
  enableResourceNameDnsAAAARecord: boolean;
  subnetArn: string | null;
  ownerId: string | null;
  blockPublicAccess: string | null;
  tags: Ec2Tag[];
}

export interface NewSubnetInput {
  name?: string;
  availabilityZone?: string;
  cidrBlock: string;
  tags: Ec2Tag[];
}

export interface CreateSubnetsInput {
  vpcId: string;
  subnets: NewSubnetInput[];
}

export interface CreatedSubnet {
  subnetId: string;
  name: string | null;
  cidrBlock: string | null;
  availabilityZone: string | null;
}

/** The subnet that stopped a create run, by its position in the request (0-based). */
export interface CreateSubnetFailure {
  index: number;
  cidrBlock: string;
  code: string;
  message: string;
}

export interface CreateSubnetsResult {
  subnets: CreatedSubnet[];
  failure: CreateSubnetFailure | null;
}

export type HostnameType = 'ip-name' | 'resource-name';

/** Only the settings that changed; the API sends one ModifySubnetAttribute per setting. */
export interface SubnetSettingsInput {
  mapPublicIpOnLaunch?: boolean;
  hostnameType?: HostnameType;
  enableResourceNameDnsARecord?: boolean;
}
