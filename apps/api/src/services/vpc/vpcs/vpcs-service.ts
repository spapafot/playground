import {
  AssociateDhcpOptionsCommand,
  CreateDefaultVpcCommand,
  CreateVpcCommand,
  DeleteVpcCommand,
  DescribeVpcAttributeCommand,
  DescribeVpcsCommand,
  type EC2Client,
  ModifyVpcAttributeCommand,
  type ModifyVpcAttributeRequest,
  type NetworkAcl,
  paginateDescribeVpcs,
  type ResourceType,
  type RouteTable,
  type Tag,
  type TagSpecification,
  type Vpc,
  type VpcEncryptionControl,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { applyAllOrNothing, type Change } from '../all-or-nothing.js';
import { VpcRequestError } from '../vpc-errors.js';
import { isActiveCidrState } from '../vpc-cidrs.js';
import { listNetworkAcls, listRouteTables, mainRouteTable } from '../vpc-lookups.js';
import {
  createEncryptionControl,
  deleteEncryptionControls,
  type EncryptionControlChoice,
  listEncryptionControls,
} from '../encryption-controls/encryption-controls-service.js';

const NAME_TAG_KEY = 'Name';
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
// The console names the pool of Amazon-provided IPv6 blocks "Amazon"; the emulator reports
// only IpSource "amazon"
const AMAZON_IPV6_POOL = 'Amazon';
const AMAZON_IP_SOURCE = 'amazon';

export const VALIDATION_ERROR = 'VALIDATION_ERROR';
export const DNS_HOSTNAMES_NEED_RESOLUTION =
  'DNS hostnames can only be enabled while DNS resolution is enabled.';

export interface VpcEncryptionControlSummary {
  id: string;
  mode: string | null;
  state: string | null;
}

export interface VpcIpv4CidrBlock {
  associationId: string;
  cidrBlock: string;
  /** "associating" or "associated"; removed blocks are left out. */
  state: string | null;
  /** The block the VPC was created with, which cannot be removed. */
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
  /** The primary IPv4 block. */
  cidrBlock: string | null;
  /** Every associated IPv4 block, the primary one first. */
  ipv4CidrBlocks: VpcIpv4CidrBlock[];
  ipv6CidrBlocks: VpcIpv6CidrBlock[];
  dhcpOptionsId: string | null;
  mainRouteTableId: string | null;
  mainNetworkAclId: string | null;
  tenancy: string | null;
  isDefault: boolean;
  ownerId: string | null;
  /** The VPC's InternetGatewayBlockMode, for example "off". */
  blockPublicAccess: string | null;
  encryptionControl: VpcEncryptionControlSummary | null;
  tags: Ec2Tag[];
}

export interface VpcAttributes {
  dnsResolution: boolean | null;
  dnsHostnames: boolean | null;
  networkAddressUsageMetrics: boolean | null;
}

export type VpcDetail = VpcSummary & VpcAttributes;

/** What the lists of one or all VPCs need besides DescribeVpcs, read once for all VPCs. */
interface VpcLookups {
  routeTables: readonly RouteTable[];
  networkAcls: readonly NetworkAcl[];
  encryptionControls: readonly VpcEncryptionControl[];
}

export function toIpv6CidrBlocks(vpc: Vpc): VpcIpv6CidrBlock[] {
  return (vpc.Ipv6CidrBlockAssociationSet ?? [])
    .filter((block) => isActiveCidrState(block.Ipv6CidrBlockState?.State))
    .map((block) => ({
      associationId: block.AssociationId ?? '',
      state: block.Ipv6CidrBlockState?.State ?? null,
      cidrBlock: block.Ipv6CidrBlock ?? '',
      networkBorderGroup: block.NetworkBorderGroup ?? null,
      pool: block.Ipv6Pool ?? (block.IpSource === AMAZON_IP_SOURCE ? AMAZON_IPV6_POOL : null),
    }));
}

export function toIpv4CidrBlocks(vpc: Vpc): VpcIpv4CidrBlock[] {
  const blocks = (vpc.CidrBlockAssociationSet ?? [])
    .filter((block) => isActiveCidrState(block.CidrBlockState?.State))
    .map((block) => ({
      associationId: block.AssociationId ?? '',
      cidrBlock: block.CidrBlock ?? '',
      state: block.CidrBlockState?.State ?? null,
      isPrimary: block.CidrBlock === vpc.CidrBlock,
    }));
  return [...blocks.filter((block) => block.isPrimary), ...blocks.filter((b) => !b.isPrimary)];
}

function toEncryptionControl(
  controls: readonly VpcEncryptionControl[],
  vpcId: string,
): VpcEncryptionControlSummary | null {
  const control = controls.find((candidate) => candidate.VpcId === vpcId);
  if (!control?.VpcEncryptionControlId) return null;
  return {
    id: control.VpcEncryptionControlId,
    mode: control.Mode ?? null,
    state: control.State ?? null,
  };
}

export function toVpcSummary(vpc: Vpc, lookups: VpcLookups): VpcSummary {
  const vpcId = vpc.VpcId ?? '';
  const mainNetworkAcl = lookups.networkAcls.find(
    (acl) => acl.VpcId === vpcId && acl.IsDefault === true,
  );
  return {
    vpcId,
    name: nameFromTags(vpc.Tags),
    state: vpc.State ?? null,
    cidrBlock: vpc.CidrBlock ?? null,
    ipv4CidrBlocks: toIpv4CidrBlocks(vpc),
    ipv6CidrBlocks: toIpv6CidrBlocks(vpc),
    dhcpOptionsId: vpc.DhcpOptionsId ?? null,
    mainRouteTableId: mainRouteTable(lookups.routeTables, vpcId)?.RouteTableId ?? null,
    mainNetworkAclId: mainNetworkAcl?.NetworkAclId ?? null,
    tenancy: vpc.InstanceTenancy ?? null,
    isDefault: vpc.IsDefault ?? false,
    ownerId: vpc.OwnerId ?? null,
    blockPublicAccess: vpc.BlockPublicAccessStates?.InternetGatewayBlockMode ?? null,
    encryptionControl: toEncryptionControl(lookups.encryptionControls, vpcId),
    tags: toTags(vpc.Tags),
  };
}

async function describeAllVpcs(client: EC2Client): Promise<Vpc[]> {
  const vpcs: Vpc[] = [];
  for await (const page of paginateDescribeVpcs({ client }, {})) vpcs.push(...(page.Vpcs ?? []));
  return vpcs;
}

/** One VPC, or 404 InvalidVpcID.NotFound (the emulator answers that itself for a missing ID). */
export async function describeVpc(client: EC2Client, vpcId: string): Promise<Vpc> {
  const output = await client.send(new DescribeVpcsCommand({ VpcIds: [vpcId] }));
  const vpc = output.Vpcs?.[0];
  if (!vpc) {
    throw new VpcRequestError(
      'InvalidVpcID.NotFound',
      `The vpc ID '${vpcId}' does not exist`,
      HTTP_NOT_FOUND,
    );
  }
  return vpc;
}

export async function listVpcs(client: EC2Client): Promise<VpcSummary[]> {
  const [vpcs, routeTables, networkAcls, encryptionControls] = await Promise.all([
    describeAllVpcs(client),
    listRouteTables(client),
    listNetworkAcls(client),
    listEncryptionControls(client),
  ]);
  const lookups = { routeTables, networkAcls, encryptionControls };
  return vpcs.map((vpc) => toVpcSummary(vpc, lookups));
}

export async function getVpcAttributes(client: EC2Client, vpcId: string): Promise<VpcAttributes> {
  const [support, hostnames, usageMetrics] = await Promise.all([
    client.send(new DescribeVpcAttributeCommand({ VpcId: vpcId, Attribute: 'enableDnsSupport' })),
    client.send(new DescribeVpcAttributeCommand({ VpcId: vpcId, Attribute: 'enableDnsHostnames' })),
    client.send(
      new DescribeVpcAttributeCommand({
        VpcId: vpcId,
        Attribute: 'enableNetworkAddressUsageMetrics',
      }),
    ),
  ]);
  return {
    dnsResolution: support.EnableDnsSupport?.Value ?? null,
    dnsHostnames: hostnames.EnableDnsHostnames?.Value ?? null,
    networkAddressUsageMetrics: usageMetrics.EnableNetworkAddressUsageMetrics?.Value ?? null,
  };
}

export async function getVpc(client: EC2Client, vpcId: string): Promise<VpcDetail> {
  const vpc = await describeVpc(client, vpcId);
  const [routeTables, networkAcls, encryptionControls, attributes] = await Promise.all([
    listRouteTables(client, vpcId),
    listNetworkAcls(client, vpcId),
    listEncryptionControls(client, [vpcId]),
    getVpcAttributes(client, vpcId),
  ]);
  return { ...toVpcSummary(vpc, { routeTables, networkAcls, encryptionControls }), ...attributes };
}

/** The Name tag plus the other tags as one TagSpecification; none when there are no tags. */
export function toTagSpecifications(
  resourceType: ResourceType,
  name: string | null | undefined,
  tags: readonly Ec2Tag[],
): TagSpecification[] | undefined {
  const allTags: Tag[] = [
    ...(name ? [{ Key: NAME_TAG_KEY, Value: name }] : []),
    ...tags.map((tag) => ({ Key: tag.key, Value: tag.value })),
  ];
  return allTags.length > 0 ? [{ ResourceType: resourceType, Tags: allTags }] : undefined;
}

export interface CreateVpcInput {
  name?: string;
  cidrBlock: string;
  amazonProvidedIpv6CidrBlock: boolean;
  tenancy: 'default' | 'dedicated';
  encryptionControl: EncryptionControlChoice;
  tags: Ec2Tag[];
}

/**
 * "VPC only": CreateVpc with the tags, then the encryption control. When the control fails the
 * VPC is removed again, so a failed create leaves nothing behind and can be retried.
 */
export async function createVpc(client: EC2Client, input: CreateVpcInput): Promise<VpcDetail> {
  const output = await client.send(
    new CreateVpcCommand({
      CidrBlock: input.cidrBlock,
      AmazonProvidedIpv6CidrBlock: input.amazonProvidedIpv6CidrBlock || undefined,
      InstanceTenancy: input.tenancy,
      TagSpecifications: toTagSpecifications('vpc', input.name, input.tags),
    }),
  );
  const vpcId = output.Vpc?.VpcId ?? '';
  if (input.encryptionControl !== 'none') {
    try {
      await createEncryptionControl(client, vpcId, input.encryptionControl);
    } catch (error) {
      await removeVpcQuietly(client, vpcId);
      throw error;
    }
  }
  return getVpc(client, vpcId);
}

/**
 * A default VPC with a subnet in every Availability Zone. EC2 refuses it while the Region has
 * a default VPC (DefaultVpcAlreadyExists).
 */
export async function createDefaultVpc(client: EC2Client): Promise<VpcDetail> {
  const output = await client.send(new CreateDefaultVpcCommand({}));
  return getVpc(client, output.Vpc?.VpcId ?? '');
}

async function removeVpcQuietly(client: EC2Client, vpcId: string): Promise<void> {
  try {
    await deleteEncryptionControls(client, vpcId);
    await client.send(new DeleteVpcCommand({ VpcId: vpcId }));
  } catch {
    // The original error is the one to report; a leftover VPC shows up in the list
  }
}

type VpcAttributesInput = Partial<Record<keyof VpcAttributes, boolean>>;

/** What AssociateDhcpOptions takes for a VPC without a set. */
const NO_DHCP_OPTIONS = 'default';

export interface VpcSettingsInput extends VpcAttributesInput {
  /** A set's ID, or "default" for none. */
  dhcpOptionsId?: string;
}

/**
 * The ModifyVpcAttribute calls that turn the current settings into the requested ones: one
 * attribute per call (the emulator refuses two), only for settings that change, and ordered
 * so DNS hostnames are never on while DNS resolution is off.
 */
export function planVpcSettingsChanges(
  vpcId: string,
  current: VpcAttributes,
  requested: VpcAttributesInput,
): ModifyVpcAttributeRequest[] {
  const finalResolution = requested.dnsResolution ?? current.dnsResolution ?? true;
  const finalHostnames = requested.dnsHostnames ?? current.dnsHostnames ?? false;
  if (finalHostnames && !finalResolution) {
    throw new VpcRequestError(VALIDATION_ERROR, DNS_HOSTNAMES_NEED_RESOLUTION, HTTP_BAD_REQUEST);
  }
  const changes = (key: keyof VpcAttributes) =>
    requested[key] !== undefined && requested[key] !== current[key];

  const resolution: ModifyVpcAttributeRequest[] = changes('dnsResolution')
    ? [{ VpcId: vpcId, EnableDnsSupport: { Value: finalResolution } }]
    : [];
  const hostnames: ModifyVpcAttributeRequest[] = changes('dnsHostnames')
    ? [{ VpcId: vpcId, EnableDnsHostnames: { Value: finalHostnames } }]
    : [];
  const usageMetrics: ModifyVpcAttributeRequest[] = changes('networkAddressUsageMetrics')
    ? [
        {
          VpcId: vpcId,
          EnableNetworkAddressUsageMetrics: { Value: requested.networkAddressUsageMetrics },
        },
      ]
    : [];
  // Turning resolution off needs hostnames off first; turning it on comes before hostnames
  const dns = finalResolution ? [...resolution, ...hostnames] : [...hostnames, ...resolution];
  return [...dns, ...usageMetrics];
}

/** The call that takes an attribute change back: each one turns a setting on or off. */
function oppositeOf({
  VpcId,
  ...attributes
}: ModifyVpcAttributeRequest): ModifyVpcAttributeRequest {
  const opposites = Object.entries(attributes).map(([name, attribute]) => [
    name,
    { Value: !attribute.Value },
  ]);
  return { VpcId, ...Object.fromEntries(opposites) };
}

/** Changes only the settings that differ, and all of them or none. */
export async function updateVpcSettings(
  client: EC2Client,
  vpcId: string,
  requested: VpcSettingsInput,
): Promise<void> {
  const { dhcpOptionsId, ...attributes } = requested;
  const { DhcpOptionsId: currentDhcpOptionsId = NO_DHCP_OPTIONS } = await describeVpc(
    client,
    vpcId,
  );
  const current = await getVpcAttributes(client, vpcId);
  const associateDhcpOptions = (id: string) =>
    client.send(new AssociateDhcpOptionsCommand({ VpcId: vpcId, DhcpOptionsId: id }));
  const setAttribute = (change: ModifyVpcAttributeRequest) =>
    client.send(new ModifyVpcAttributeCommand(change));

  const attributeChanges: Change[] = planVpcSettingsChanges(vpcId, current, attributes).map(
    (change) => async () => {
      await setAttribute(change);
      return () => setAttribute(oppositeOf(change));
    },
  );
  const dhcpChanges: Change[] =
    dhcpOptionsId !== undefined && dhcpOptionsId !== currentDhcpOptionsId
      ? [
          async () => {
            await associateDhcpOptions(dhcpOptionsId);
            return () => associateDhcpOptions(currentDhcpOptionsId);
          },
        ]
      : [];
  // First, because it is the change the emulator can refuse: the set may be gone by now
  await applyAllOrNothing([...dhcpChanges, ...attributeChanges]);
}
