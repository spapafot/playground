import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';

/** Mirrors SubnetSummary of GET /api/vpc/subnets. */
export interface SubnetSummary {
  subnetId: string;
  name: string | null;
  state: string | null;
  vpcId: string | null;
  vpcName: string | null;
  cidrBlock: string | null;
  /** A subnet has at most one IPv6 block, always a /64. */
  ipv6CidrBlock: string | null;
  ipv6CidrAssociationId: string | null;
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
  ipv6CidrBlock?: string;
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
  assignIpv6AddressOnCreation?: boolean;
  enableDns64?: boolean;
  enableResourceNameDnsAAAARecord?: boolean;
}

export interface SubnetIpv6CidrBlock {
  associationId: string;
  cidrBlock: string;
}

export type CidrReservationType = 'prefix' | 'explicit';

export interface CidrReservation {
  reservationId: string;
  subnetId: string;
  ipVersion: 'ipv4' | 'ipv6';
  cidrBlock: string;
  reservationType: string | null;
  description: string | null;
}

export interface CreateCidrReservationInput {
  reservationType: CidrReservationType;
  cidrBlock: string;
  description?: string;
}

/**
 * "Edit subnet associations" of a route table or a network ACL: the subnets it ends up with, and
 * the ones that the page showed when it opened. The API refuses the save when they differ from
 * the ones it has now.
 */
export interface SaveSubnetAssociationsInput {
  subnetIds: string[];
  previousSubnetIds: string[];
}
