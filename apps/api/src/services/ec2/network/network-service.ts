import {
  type AvailabilityZone,
  DescribeAvailabilityZonesCommand,
  type EC2Client,
  type Filter,
  type SecurityGroup,
  type SecurityGroupForVpc,
  type Subnet,
  type Vpc,
  paginateDescribeSecurityGroups,
  paginateDescribeSubnets,
  paginateDescribeVpcs,
  paginateGetSecurityGroupsForVpc,
} from '@aws-sdk/client-ec2';
import { nameFromTags } from '../ec2-mappers.js';

const ASSOCIATED_STATE = 'associated';

export interface VpcSummary {
  vpcId: string;
  /** The "Name" tag, or null. */
  name: string | null;
  cidrBlock: string | null;
  isDefault: boolean;
  state: string | null;
}

export interface SubnetSummary {
  subnetId: string;
  name: string | null;
  vpcId: string | null;
  availabilityZone: string | null;
  availabilityZoneId: string | null;
  cidrBlock: string | null;
  ipv6CidrBlock: string | null;
  availableIpAddressCount: number | null;
  defaultForAz: boolean;
  mapPublicIpOnLaunch: boolean;
  state: string | null;
}

export interface AvailabilityZoneSummary {
  zoneName: string;
  zoneId: string | null;
  zoneType: string | null;
  state: string | null;
  regionName: string | null;
}

/** The few fields the security group pickers need; the Security Groups area has the rest. */
export interface SecurityGroupOption {
  groupId: string;
  groupName: string;
  description: string;
  vpcId: string | null;
}

export function toVpcSummary(vpc: Vpc): VpcSummary {
  return {
    vpcId: vpc.VpcId ?? '',
    name: nameFromTags(vpc.Tags),
    cidrBlock: vpc.CidrBlock ?? null,
    isDefault: vpc.IsDefault ?? false,
    state: vpc.State ?? null,
  };
}

export function toSubnetSummary(subnet: Subnet): SubnetSummary {
  return {
    subnetId: subnet.SubnetId ?? '',
    name: nameFromTags(subnet.Tags),
    vpcId: subnet.VpcId ?? null,
    availabilityZone: subnet.AvailabilityZone ?? null,
    availabilityZoneId: subnet.AvailabilityZoneId ?? null,
    cidrBlock: subnet.CidrBlock ?? null,
    ipv6CidrBlock:
      subnet.Ipv6CidrBlockAssociationSet?.find(
        (association) => association.Ipv6CidrBlockState?.State === ASSOCIATED_STATE,
      )?.Ipv6CidrBlock ?? null,
    availableIpAddressCount: subnet.AvailableIpAddressCount ?? null,
    defaultForAz: subnet.DefaultForAz ?? false,
    mapPublicIpOnLaunch: subnet.MapPublicIpOnLaunch ?? false,
    state: subnet.State ?? null,
  };
}

export function toAvailabilityZoneSummary(zone: AvailabilityZone): AvailabilityZoneSummary {
  return {
    zoneName: zone.ZoneName ?? '',
    zoneId: zone.ZoneId ?? null,
    zoneType: zone.ZoneType ?? null,
    state: zone.State ?? null,
    regionName: zone.RegionName ?? null,
  };
}

export function toSecurityGroupOption(group: SecurityGroup): SecurityGroupOption {
  return {
    groupId: group.GroupId ?? '',
    groupName: group.GroupName ?? '',
    description: group.Description ?? '',
    vpcId: group.VpcId ?? null,
  };
}

/** The group's own VPC differs from the asked one when it is only associated with that VPC. */
export function toSecurityGroupForVpcOption(group: SecurityGroupForVpc): SecurityGroupOption {
  return {
    groupId: group.GroupId ?? '',
    groupName: group.GroupName ?? '',
    description: group.Description ?? '',
    vpcId: group.PrimaryVpcId ?? null,
  };
}

function vpcFilters(vpcId: string | undefined): Filter[] | undefined {
  return vpcId ? [{ Name: 'vpc-id', Values: [vpcId] }] : undefined;
}

export function createNetworkService(getClient: () => EC2Client) {
  async function listVpcs(): Promise<VpcSummary[]> {
    const vpcs: VpcSummary[] = [];
    for await (const page of paginateDescribeVpcs({ client: getClient() }, {})) {
      vpcs.push(...(page.Vpcs ?? []).map(toVpcSummary));
    }
    return vpcs;
  }

  async function listSubnets(vpcId?: string): Promise<SubnetSummary[]> {
    const subnets: SubnetSummary[] = [];
    const pages = paginateDescribeSubnets({ client: getClient() }, { Filters: vpcFilters(vpcId) });
    for await (const page of pages) {
      subnets.push(...(page.Subnets ?? []).map(toSubnetSummary));
    }
    // The console lists subnets by Availability Zone
    return subnets.sort((first, second) =>
      (first.availabilityZone ?? '').localeCompare(second.availabilityZone ?? ''),
    );
  }

  async function listAvailabilityZones(): Promise<AvailabilityZoneSummary[]> {
    const response = await getClient().send(new DescribeAvailabilityZonesCommand({}));
    return (response.AvailabilityZones ?? []).map(toAvailabilityZoneSummary);
  }

  async function listAllSecurityGroups(): Promise<SecurityGroupOption[]> {
    const groups: SecurityGroupOption[] = [];
    for await (const page of paginateDescribeSecurityGroups({ client: getClient() }, {})) {
      groups.push(...(page.SecurityGroups ?? []).map(toSecurityGroupOption));
    }
    return groups;
  }

  /** The groups a VPC's network interfaces can use: its own and those associated with it. */
  async function listSecurityGroupsForVpc(vpcId: string): Promise<SecurityGroupOption[]> {
    const groups: SecurityGroupOption[] = [];
    const pages = paginateGetSecurityGroupsForVpc({ client: getClient() }, { VpcId: vpcId });
    for await (const page of pages) {
      groups.push(...(page.SecurityGroupForVpcs ?? []).map(toSecurityGroupForVpcOption));
    }
    return groups;
  }

  function listSecurityGroups(vpcId?: string): Promise<SecurityGroupOption[]> {
    return vpcId ? listSecurityGroupsForVpc(vpcId) : listAllSecurityGroups();
  }

  return { listVpcs, listSubnets, listAvailabilityZones, listSecurityGroups };
}

export type NetworkService = ReturnType<typeof createNetworkService>;
