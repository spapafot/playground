import {
  AssociateRouteTableCommand,
  CreateSubnetCommand,
  DeleteSubnetCommand,
  DescribeAvailabilityZonesCommand,
  DescribeSubnetsCommand,
  DisassociateRouteTableCommand,
  type EC2Client,
  type Filter,
  type HostnameType,
  ModifySubnetAttributeCommand,
  type ModifySubnetAttributeCommandInput,
  type NetworkAcl,
  ReplaceRouteTableAssociationCommand,
  type RouteTable,
  type Subnet,
  type SubnetIpv6CidrBlockAssociation,
  paginateDescribeSubnets,
  paginateDescribeVpcs,
} from '@aws-sdk/client-ec2';
import { toApiError } from '../../../emulator/errors.js';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { applyAllOrNothing } from '../all-or-nothing.js';
import { listTargetNetworkBlockers } from '../client-vpn/endpoints-service.js';
import { assertNoBlockers } from '../deletion-blockers.js';
import { listRouteServerEndpointBlockers } from '../route-servers/route-server-endpoints-service.js';
import { listTransitGatewayAttachments } from '../vpcs/vpc-dependencies.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { isActiveCidrState } from '../vpc-cidrs.js';
import { DEFAULT_VPC_PROTECTED, VpcRequestError } from '../vpc-errors.js';
import {
  listNetworkAcls,
  listRouteTables,
  mainRouteTable,
  networkAclForSubnet,
  routeTableForSubnet,
  routesToInternetGateway,
} from '../vpc-lookups.js';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;

export interface SubnetSummary {
  subnetId: string;
  /** The "Name" tag, or null. */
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
  /** True when the subnet has its own association; false when it uses the main route table. */
  routeTableExplicit: boolean;
  /** "Yes (public)" in the console: the subnet's route table routes to an internet gateway. */
  internetAccess: boolean;
  networkAclId: string | null;
  defaultForAz: boolean;
  mapPublicIpOnLaunch: boolean;
  assignIpv6AddressOnCreation: boolean;
  ipv6Native: boolean;
  enableDns64: boolean;
  hostnameType: string | null;
  enableResourceNameDnsARecord: boolean;
  enableResourceNameDnsAAAARecord: boolean;
  subnetArn: string | null;
  ownerId: string | null;
  /** InternetGatewayBlockMode, "off" in the emulator. */
  blockPublicAccess: string | null;
  tags: Ec2Tag[];
}

export interface NewSubnetInput {
  name?: string;
  availabilityZone?: string;
  cidrBlock: string;
  /** A /64 of the VPC's IPv6 block. */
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

/** The subnet that stopped Create subnet, by its position in the request (0-based). */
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

export interface SubnetSettingsInput {
  mapPublicIpOnLaunch?: boolean;
  hostnameType?: HostnameType;
  enableResourceNameDnsARecord?: boolean;
  assignIpv6AddressOnCreation?: boolean;
  enableDns64?: boolean;
  enableResourceNameDnsAAAARecord?: boolean;
}

/** What the list needs besides the subnets: read once for every subnet. */
interface SubnetLookups {
  routeTables: readonly RouteTable[];
  networkAcls: readonly NetworkAcl[];
  vpcNames: ReadonlyMap<string, string | null>;
  networkBorderGroups: ReadonlyMap<string, string>;
}

function vpcFilter(vpcId: string | undefined): Filter[] | undefined {
  return vpcId ? [{ Name: 'vpc-id', Values: [vpcId] }] : undefined;
}

/** The subnet's IPv6 block. Removed ones stay in the set as "disassociated". */
export function activeIpv6Association(subnet: Subnet): SubnetIpv6CidrBlockAssociation | undefined {
  return (subnet.Ipv6CidrBlockAssociationSet ?? []).find((association) =>
    isActiveCidrState(association.Ipv6CidrBlockState?.State),
  );
}

export function toSubnetSummary(subnet: Subnet, lookups: SubnetLookups): SubnetSummary {
  const subnetId = subnet.SubnetId ?? '';
  const vpcId = subnet.VpcId ?? null;
  const { table, explicit } = routeTableForSubnet(lookups.routeTables, subnetId, vpcId ?? '');
  const dnsOptions = subnet.PrivateDnsNameOptionsOnLaunch;
  const ipv6Block = activeIpv6Association(subnet);
  return {
    subnetId,
    name: nameFromTags(subnet.Tags),
    state: subnet.State ?? null,
    vpcId,
    vpcName: vpcId ? (lookups.vpcNames.get(vpcId) ?? null) : null,
    cidrBlock: subnet.CidrBlock ?? null,
    ipv6CidrBlock: ipv6Block?.Ipv6CidrBlock ?? null,
    ipv6CidrAssociationId: ipv6Block?.AssociationId ?? null,
    availableIpAddressCount: subnet.AvailableIpAddressCount ?? null,
    availabilityZone: subnet.AvailabilityZone ?? null,
    availabilityZoneId: subnet.AvailabilityZoneId ?? null,
    networkBorderGroup: lookups.networkBorderGroups.get(subnet.AvailabilityZone ?? '') ?? null,
    routeTableId: table?.RouteTableId ?? null,
    routeTableName: nameFromTags(table?.Tags),
    routeTableExplicit: explicit,
    internetAccess: routesToInternetGateway(table),
    networkAclId: networkAclForSubnet(lookups.networkAcls, subnetId)?.NetworkAclId ?? null,
    defaultForAz: subnet.DefaultForAz ?? false,
    mapPublicIpOnLaunch: subnet.MapPublicIpOnLaunch ?? false,
    assignIpv6AddressOnCreation: subnet.AssignIpv6AddressOnCreation ?? false,
    ipv6Native: subnet.Ipv6Native ?? false,
    enableDns64: subnet.EnableDns64 ?? false,
    hostnameType: dnsOptions?.HostnameType ?? null,
    enableResourceNameDnsARecord: dnsOptions?.EnableResourceNameDnsARecord ?? false,
    enableResourceNameDnsAAAARecord: dnsOptions?.EnableResourceNameDnsAAAARecord ?? false,
    subnetArn: subnet.SubnetArn ?? null,
    ownerId: subnet.OwnerId ?? null,
    blockPublicAccess: subnet.BlockPublicAccessStates?.InternetGatewayBlockMode ?? null,
    tags: toTags(subnet.Tags),
  };
}

/** VPC ID to its Name tag, for the "<vpc id> | <name>" columns. */
export async function listVpcNames(
  client: EC2Client,
  vpcId: string | undefined,
): Promise<Map<string, string | null>> {
  const names = new Map<string, string | null>();
  const pages = paginateDescribeVpcs({ client }, vpcId ? { VpcIds: [vpcId] } : {});
  for await (const page of pages) {
    for (const vpc of page.Vpcs ?? []) {
      if (vpc.VpcId) names.set(vpc.VpcId, nameFromTags(vpc.Tags));
    }
  }
  return names;
}

/** Zone name to network border group ("us-east-1" for the emulator's zones). */
async function listNetworkBorderGroups(client: EC2Client): Promise<Map<string, string>> {
  const output = await client.send(new DescribeAvailabilityZonesCommand({}));
  const groups = new Map<string, string>();
  for (const zone of output.AvailabilityZones ?? []) {
    if (zone.ZoneName && zone.NetworkBorderGroup) {
      groups.set(zone.ZoneName, zone.NetworkBorderGroup);
    }
  }
  return groups;
}

async function readLookups(client: EC2Client, vpcId: string | undefined): Promise<SubnetLookups> {
  const [routeTables, networkAcls, vpcNames, networkBorderGroups] = await Promise.all([
    listRouteTables(client, vpcId),
    listNetworkAcls(client, vpcId),
    listVpcNames(client, vpcId),
    listNetworkBorderGroups(client),
  ]);
  return { routeTables, networkAcls, vpcNames, networkBorderGroups };
}

export async function describeSubnets(client: EC2Client, vpcId?: string): Promise<Subnet[]> {
  const subnets: Subnet[] = [];
  for await (const page of paginateDescribeSubnets({ client }, { Filters: vpcFilter(vpcId) })) {
    subnets.push(...(page.Subnets ?? []));
  }
  return subnets;
}

export async function describeSubnet(client: EC2Client, subnetId: string): Promise<Subnet> {
  const output = await client.send(new DescribeSubnetsCommand({ SubnetIds: [subnetId] }));
  const subnet = output.Subnets?.[0];
  if (!subnet) {
    throw new VpcRequestError(
      'InvalidSubnetID.NotFound',
      `The subnet ID '${subnetId}' does not exist`,
      HTTP_NOT_FOUND,
    );
  }
  return subnet;
}

export async function listSubnets(client: EC2Client, vpcId?: string): Promise<SubnetSummary[]> {
  const [subnets, lookups] = await Promise.all([
    describeSubnets(client, vpcId),
    readLookups(client, vpcId),
  ]);
  return subnets.map((subnet) => toSubnetSummary(subnet, lookups));
}

export async function getSubnet(client: EC2Client, subnetId: string): Promise<SubnetSummary> {
  const subnet = await describeSubnet(client, subnetId);
  return toSubnetSummary(subnet, await readLookups(client, subnet.VpcId));
}

/**
 * Creates the subnets one by one in the request's order, as the console does. The first
 * failure stops the run: when no subnet was created the error is thrown, otherwise the created
 * subnets come back with the failure, so the page can say which ones exist.
 */
export async function createSubnets(
  client: EC2Client,
  input: CreateSubnetsInput,
): Promise<CreateSubnetsResult> {
  const created: CreatedSubnet[] = [];
  for (const [index, subnet] of input.subnets.entries()) {
    try {
      const output = await client.send(
        new CreateSubnetCommand({
          VpcId: input.vpcId,
          CidrBlock: subnet.cidrBlock,
          Ipv6CidrBlock: subnet.ipv6CidrBlock,
          AvailabilityZone: subnet.availabilityZone,
          TagSpecifications: nameTagSpecifications('subnet', subnet.name, subnet.tags),
        }),
      );
      created.push({
        subnetId: output.Subnet?.SubnetId ?? '',
        name: nameFromTags(output.Subnet?.Tags),
        cidrBlock: output.Subnet?.CidrBlock ?? null,
        availabilityZone: output.Subnet?.AvailabilityZone ?? null,
      });
    } catch (error) {
      if (created.length === 0) throw error;
      const apiError = toApiError(error);
      return {
        subnets: created,
        failure: {
          index,
          cidrBlock: subnet.cidrBlock,
          code: apiError.code,
          message: apiError.message,
        },
      };
    }
  }
  return { subnets: created, failure: null };
}

/** One ModifySubnetAttribute per setting: the emulator (and EC2) refuse two in one call. */
export function settingsToModifications(
  subnetId: string,
  settings: SubnetSettingsInput,
): ModifySubnetAttributeCommandInput[] {
  const modifications: ModifySubnetAttributeCommandInput[] = [];
  if (settings.mapPublicIpOnLaunch !== undefined) {
    modifications.push({
      SubnetId: subnetId,
      MapPublicIpOnLaunch: { Value: settings.mapPublicIpOnLaunch },
    });
  }
  if (settings.hostnameType !== undefined) {
    modifications.push({
      SubnetId: subnetId,
      PrivateDnsHostnameTypeOnLaunch: settings.hostnameType,
    });
  }
  if (settings.enableResourceNameDnsARecord !== undefined) {
    modifications.push({
      SubnetId: subnetId,
      EnableResourceNameDnsARecordOnLaunch: { Value: settings.enableResourceNameDnsARecord },
    });
  }
  if (settings.assignIpv6AddressOnCreation !== undefined) {
    modifications.push({
      SubnetId: subnetId,
      AssignIpv6AddressOnCreation: { Value: settings.assignIpv6AddressOnCreation },
    });
  }
  if (settings.enableDns64 !== undefined) {
    modifications.push({ SubnetId: subnetId, EnableDns64: { Value: settings.enableDns64 } });
  }
  if (settings.enableResourceNameDnsAAAARecord !== undefined) {
    modifications.push({
      SubnetId: subnetId,
      EnableResourceNameDnsAAAARecordOnLaunch: {
        Value: settings.enableResourceNameDnsAAAARecord,
      },
    });
  }
  return modifications;
}

function currentSettings(subnet: Subnet): Required<SubnetSettingsInput> {
  const dnsOptions = subnet.PrivateDnsNameOptionsOnLaunch;
  return {
    mapPublicIpOnLaunch: subnet.MapPublicIpOnLaunch ?? false,
    hostnameType: dnsOptions?.HostnameType === 'resource-name' ? 'resource-name' : 'ip-name',
    enableResourceNameDnsARecord: dnsOptions?.EnableResourceNameDnsARecord ?? false,
    assignIpv6AddressOnCreation: subnet.AssignIpv6AddressOnCreation ?? false,
    enableDns64: subnet.EnableDns64 ?? false,
    enableResourceNameDnsAAAARecord: dnsOptions?.EnableResourceNameDnsAAAARecord ?? false,
  };
}

/** Changes only the settings that differ, one call each, and all of them or none. */
export async function updateSubnetSettings(
  client: EC2Client,
  subnetId: string,
  settings: SubnetSettingsInput,
): Promise<void> {
  const current = currentSettings(await describeSubnet(client, subnetId));
  const send = async (value: SubnetSettingsInput) => {
    for (const modification of settingsToModifications(subnetId, value)) {
      await client.send(new ModifySubnetAttributeCommand(modification));
    }
  };
  const changedKeys = (Object.keys(current) as (keyof SubnetSettingsInput)[]).filter(
    (key) => settings[key] !== undefined && settings[key] !== current[key],
  );
  await applyAllOrNothing(
    changedKeys.map((key) => async () => {
      await send({ [key]: settings[key] });
      return () => send({ [key]: current[key] });
    }),
  );
}

/** The call that gives a subnet its new route table; null when nothing has to change. */
export type RouteTableChange =
  | { kind: 'associate'; routeTableId: string; subnetId: string }
  | { kind: 'replace'; associationId: string; routeTableId: string }
  | { kind: 'disassociate'; associationId: string };

/**
 * Choosing the main route table removes the explicit association; another table replaces it,
 * or becomes a new association for a subnet on the main table. AssociateRouteTable on a subnet
 * that has an association answers Resource.AlreadyAssociated, so a change must replace it.
 */
export function planRouteTableChange(
  tables: readonly RouteTable[],
  subnetId: string,
  vpcId: string,
  routeTableId: string,
): RouteTableChange | null {
  const target = tables.find((table) => table.RouteTableId === routeTableId);
  if (!target || target.VpcId !== vpcId) {
    throw new VpcRequestError(
      'InvalidParameterValue',
      `The subnet's VPC ${vpcId} has no route table ${routeTableId}.`,
      HTTP_BAD_REQUEST,
    );
  }
  const { table: currentTable, explicit } = routeTableForSubnet(tables, subnetId, vpcId);
  const associationId = explicit
    ? currentTable?.Associations?.find((association) => association.SubnetId === subnetId)
        ?.RouteTableAssociationId
    : undefined;
  const isMain = mainRouteTable(tables, vpcId)?.RouteTableId === routeTableId;

  if (isMain) {
    return associationId ? { kind: 'disassociate', associationId } : null;
  }
  if (!associationId) return { kind: 'associate', routeTableId, subnetId };
  if (currentTable?.RouteTableId === routeTableId) return null;
  return { kind: 'replace', associationId, routeTableId };
}

export async function applyRouteTableChange(
  client: EC2Client,
  change: RouteTableChange,
): Promise<void> {
  if (change.kind === 'associate') {
    await client.send(
      new AssociateRouteTableCommand({
        RouteTableId: change.routeTableId,
        SubnetId: change.subnetId,
      }),
    );
  } else if (change.kind === 'replace') {
    await client.send(
      new ReplaceRouteTableAssociationCommand({
        AssociationId: change.associationId,
        RouteTableId: change.routeTableId,
      }),
    );
  } else {
    await client.send(new DisassociateRouteTableCommand({ AssociationId: change.associationId }));
  }
}

export async function setSubnetRouteTable(
  client: EC2Client,
  subnetId: string,
  routeTableId: string,
): Promise<void> {
  const subnet = await describeSubnet(client, subnetId);
  const vpcId = subnet.VpcId ?? '';
  const tables = await listRouteTables(client, vpcId);
  const change = planRouteTableChange(tables, subnetId, vpcId, routeTableId);
  if (change) await applyRouteTableChange(client, change);
}

/** AWS keeps a subnet that an attachment uses; the emulator leaves the attachment without it. */
async function assertNoTransitGatewayAttachment(
  client: EC2Client,
  vpcId: string,
  subnetId: string,
): Promise<void> {
  const attachments = await listTransitGatewayAttachments(client, vpcId);
  const attachment = attachments.find(({ SubnetIds }) => SubnetIds?.includes(subnetId));
  if (attachment) {
    throw new VpcRequestError(
      'DependencyViolation',
      `The transit gateway attachment ${attachment.TransitGatewayAttachmentId} uses this subnet. Remove the subnet from the attachment or delete the attachment first.`,
    );
  }
}

export async function deleteSubnet(client: EC2Client, subnetId: string): Promise<void> {
  const subnet = await describeSubnet(client, subnetId);
  if (subnet.DefaultForAz) {
    throw new VpcRequestError(DEFAULT_VPC_PROTECTED, 'Playground does not delete default subnets.');
  }
  const vpcId = subnet.VpcId ?? '';
  assertNoBlockers([
    ...(await listRouteServerEndpointBlockers(client, 'subnet', subnetId)),
    ...(await listTargetNetworkBlockers(client, 'subnet', { vpcId, subnetId })),
  ]);
  await assertNoTransitGatewayAttachment(client, vpcId, subnetId);
  await client.send(new DeleteSubnetCommand({ SubnetId: subnetId }));
}
