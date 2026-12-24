import { MAX_TAG_COUNT, type TagDraft, validateTags } from '../../../utils/tags';
import {
  cidrsOverlap,
  containsCidr,
  defaultSubnetLayout,
  parseIpv4Cidr,
  validateCidr,
} from '../components/cidr';
import type {
  CreateVpcRequest,
  EncryptionControlChoice,
  Tenancy,
  VpcWorkflowRequest,
} from './create-vpc-api';
import type { VpcAndMoreLayout } from './vpc-and-more-plan';

/** The values, defaults and checks of both Create VPC tiles. */

export type CreateVpcMode = 'vpc-only' | 'vpc-and-more';

const NAME_TAG_KEY = 'Name';
// A tag value holds up to 256 characters
const MAX_NAME_LENGTH = 256;
// Room for the longest generated suffix ("-subnet-private6-us-east-1a"), as the API allows
const MAX_NAME_PREFIX_LENGTH = 200;
const DEFAULT_AZ_COUNT = 2;
/** "VPC and more" keeps one tag for the generated Name: "You can add 49 more tags." */
export const MAX_ADDITIONAL_TAGS = MAX_TAG_COUNT - 1;

export const NAME_TOO_LONG_ERROR = 'The name can be up to 256 characters long.';
export const NAME_PREFIX_REQUIRED_ERROR = 'Enter a value for the Name tag.';
export const NAME_PREFIX_TOO_LONG_ERROR = 'The value can be up to 200 characters long.';
export const NAME_TAG_IN_TAGS_ERROR = 'Set the Name tag with "Name tag - optional" above.';
export const ADDITIONAL_NAME_TAG_ERROR = 'Do not set the Name tag here.';
export const DUPLICATE_ZONE_ERROR = 'Choose a different Availability Zone for each AZ.';
export const MISSING_ZONE_ERROR = 'Choose an Availability Zone.';
export const SUBNET_OUTSIDE_VPC_ERROR = 'The CIDR block must be within the VPC CIDR block.';
export const SUBNET_OVERLAP_ERROR = 'The CIDR block overlaps another subnet.';
export const SUBNETS_DO_NOT_FIT_ERROR =
  'The subnets do not fit in the VPC CIDR block. Choose a larger VPC CIDR block or fewer subnets.';

export interface VpcOnlyValues {
  name: string;
  cidrBlock: string;
  ipv6: 'none' | 'amazon';
  tenancy: Tenancy;
  encryptionControl: EncryptionControlChoice;
  tags: TagDraft[];
}

export interface VpcAndMoreValues {
  autoGenerateNames: boolean;
  namePrefix: string;
  cidrBlock: string;
  tenancy: Tenancy;
  encryptionControl: EncryptionControlChoice;
  azCount: number;
  /** "Customize AZs": the zone chosen for each AZ; null keeps the default zone. */
  zoneChoices: Array<string | null>;
  publicSubnetsPerAz: number;
  privateSubnetsPerAz: number;
  /** "Customize subnets CIDR blocks": edited blocks by subnet key; others follow the layout. */
  subnetCidrOverrides: Readonly<Record<string, string>>;
  natGateways: 'none' | 'zonal';
  vpcEndpoints: 'none' | 's3-gateway';
  ipv6: 'none' | 'amazon';
  /** Used only with an IPv6 block and private subnets. */
  egressOnlyInternetGateway: boolean;
  dnsHostnames: boolean;
  dnsResolution: boolean;
  tags: TagDraft[];
}

export const DEFAULT_VPC_ONLY_VALUES: VpcOnlyValues = {
  name: '',
  cidrBlock: '',
  ipv6: 'none',
  tenancy: 'default',
  encryptionControl: 'none',
  tags: [],
};

/** As captured (05): "project", 10.0.0.0/16, 2 AZs, one public and one private subnet each. */
export const DEFAULT_VPC_AND_MORE_VALUES: VpcAndMoreValues = {
  autoGenerateNames: true,
  namePrefix: 'project',
  cidrBlock: '10.0.0.0/16',
  tenancy: 'default',
  encryptionControl: 'none',
  azCount: DEFAULT_AZ_COUNT,
  zoneChoices: [],
  publicSubnetsPerAz: 1,
  privateSubnetsPerAz: 1,
  subnetCidrOverrides: {},
  natGateways: 'none',
  vpcEndpoints: 's3-gateway',
  ipv6: 'none',
  egressOnlyInternetGateway: false,
  dnsHostnames: true,
  dnsResolution: true,
  tags: [],
};

const ENCRYPTION_CHOICES: readonly EncryptionControlChoice[] = ['none', 'monitor', 'enforce'];

export function toEncryptionChoice(value: string): EncryptionControlChoice {
  return ENCRYPTION_CHOICES.find((choice) => choice === value) ?? 'none';
}

export function subnetKey(kind: 'public' | 'private', index: number): string {
  return `${kind}-${index}`;
}

/** The zone of each AZ: the "Customize AZs" choice, else the Region's zones in order. */
export function selectedZones(values: VpcAndMoreValues, zoneNames: readonly string[]): string[] {
  return Array.from(
    { length: values.azCount },
    (_, index) => values.zoneChoices[index] ?? zoneNames[index] ?? '',
  );
}

export interface SubnetCidrs {
  publicCidrs: string[];
  privateCidrs: string[];
  /** False when the default layout does not fit in the VPC block. */
  layoutFits: boolean;
}

/** The subnet blocks: the default layout for the VPC block, with the edited ones on top. */
export function subnetCidrs(values: VpcAndMoreValues): SubnetCidrs {
  const publicCount = values.publicSubnetsPerAz * values.azCount;
  const privateCount = values.privateSubnetsPerAz * values.azCount;
  const vpcCidr = parseIpv4Cidr(values.cidrBlock);
  const layout = vpcCidr ? defaultSubnetLayout(vpcCidr, publicCount, privateCount) : null;
  const pick = (kind: 'public' | 'private', count: number, defaults: readonly string[]) =>
    Array.from(
      { length: count },
      (_, index) => values.subnetCidrOverrides[subnetKey(kind, index + 1)] ?? defaults[index] ?? '',
    );
  return {
    publicCidrs: pick('public', publicCount, layout?.publicCidrs ?? []),
    privateCidrs: pick('private', privateCount, layout?.privateCidrs ?? []),
    layoutFits: layout !== null,
  };
}

export function namePrefixOf(values: VpcAndMoreValues): string | null {
  return values.autoGenerateNames ? values.namePrefix.trim() : null;
}

/** What the Preview draws and the workflow creates. */
export function layoutOf(values: VpcAndMoreValues, zoneNames: readonly string[]): VpcAndMoreLayout {
  const { publicCidrs, privateCidrs } = subnetCidrs(values);
  return {
    namePrefix: namePrefixOf(values) || null,
    zones: selectedZones(values, zoneNames),
    publicSubnetCidrs: publicCidrs,
    privateSubnetCidrs: privateCidrs,
    natGateways: publicCidrs.length > 0 ? values.natGateways : 'none',
    vpcEndpoints: values.vpcEndpoints,
    ipv6: values.ipv6,
    egressOnlyInternetGateway:
      values.egressOnlyInternetGateway && values.ipv6 === 'amazon' && privateCidrs.length > 0,
  };
}

function toTags(tags: readonly TagDraft[]) {
  return tags.map((tag) => ({ key: tag.key.trim(), value: tag.value }));
}

function tagErrors(tags: TagDraft[], nameTagError: string): Array<string | null> {
  return validateTags(tags).map(
    (error, index) => error ?? (tags[index]?.key.trim() === NAME_TAG_KEY ? nameTagError : null),
  );
}

export interface VpcOnlyErrors {
  name?: string;
  cidrBlock?: string;
  tags: Array<string | null>;
}

export function validateVpcOnly(values: VpcOnlyValues): VpcOnlyErrors {
  return {
    name: values.name.trim().length > MAX_NAME_LENGTH ? NAME_TOO_LONG_ERROR : undefined,
    cidrBlock: validateCidr(values.cidrBlock) ?? undefined,
    tags: tagErrors(values.tags, NAME_TAG_IN_TAGS_ERROR),
  };
}

export function hasVpcOnlyErrors(errors: VpcOnlyErrors): boolean {
  return Boolean(errors.name || errors.cidrBlock || errors.tags.some(Boolean));
}

export function toCreateVpcRequest(values: VpcOnlyValues): CreateVpcRequest {
  const name = values.name.trim();
  return {
    ...(name ? { name } : {}),
    cidrBlock: values.cidrBlock.trim(),
    amazonProvidedIpv6CidrBlock: values.ipv6 === 'amazon',
    tenancy: values.tenancy,
    encryptionControl: values.encryptionControl,
    tags: toTags(values.tags),
  };
}

export interface VpcAndMoreErrors {
  namePrefix?: string;
  cidrBlock?: string;
  /** By AZ position. */
  zones: Array<string | undefined>;
  publicCidrs: Array<string | undefined>;
  privateCidrs: Array<string | undefined>;
  /** The default layout does not fit and no block was edited to fix it. */
  layout?: string;
  tags: Array<string | null>;
}

function namePrefixError(values: VpcAndMoreValues): string | undefined {
  if (!values.autoGenerateNames) return undefined;
  const prefix = values.namePrefix.trim();
  if (!prefix) return NAME_PREFIX_REQUIRED_ERROR;
  return prefix.length > MAX_NAME_PREFIX_LENGTH ? NAME_PREFIX_TOO_LONG_ERROR : undefined;
}

function subnetCidrErrors(vpcCidrBlock: string, cidrs: readonly string[], earlier: string[]) {
  const vpcCidr = parseIpv4Cidr(vpcCidrBlock);
  return cidrs.map((cidrBlock) => {
    const formatError = validateCidr(cidrBlock);
    if (formatError) return formatError;
    const cidr = parseIpv4Cidr(cidrBlock);
    if (!cidr) return undefined;
    if (vpcCidr && !containsCidr(vpcCidr, cidr)) return SUBNET_OUTSIDE_VPC_ERROR;
    const overlaps = earlier.some((other) => {
      const otherCidr = parseIpv4Cidr(other);
      return otherCidr !== null && cidrsOverlap(otherCidr, cidr);
    });
    earlier.push(cidrBlock);
    return overlaps ? SUBNET_OVERLAP_ERROR : undefined;
  });
}

export function validateVpcAndMore(
  values: VpcAndMoreValues,
  zoneNames: readonly string[],
): VpcAndMoreErrors {
  const zones = selectedZones(values, zoneNames);
  const { publicCidrs, privateCidrs, layoutFits } = subnetCidrs(values);
  const cidrBlockError = validateCidr(values.cidrBlock) ?? undefined;
  const checked: string[] = [];
  const hasSubnets = publicCidrs.length + privateCidrs.length > 0;
  return {
    namePrefix: namePrefixError(values),
    cidrBlock: cidrBlockError,
    zones: zones.map((zone, index) => {
      if (!zone) return MISSING_ZONE_ERROR;
      return zones.indexOf(zone) !== index ? DUPLICATE_ZONE_ERROR : undefined;
    }),
    publicCidrs: cidrBlockError ? [] : subnetCidrErrors(values.cidrBlock, publicCidrs, checked),
    privateCidrs: cidrBlockError ? [] : subnetCidrErrors(values.cidrBlock, privateCidrs, checked),
    layout:
      !cidrBlockError &&
      hasSubnets &&
      !layoutFits &&
      Object.keys(values.subnetCidrOverrides).length === 0
        ? SUBNETS_DO_NOT_FIT_ERROR
        : undefined,
    tags: tagErrors(values.tags, ADDITIONAL_NAME_TAG_ERROR),
  };
}

export function hasVpcAndMoreErrors(errors: VpcAndMoreErrors): boolean {
  return Boolean(
    errors.namePrefix ||
    errors.cidrBlock ||
    errors.layout ||
    errors.zones.some(Boolean) ||
    errors.publicCidrs.some(Boolean) ||
    errors.privateCidrs.some(Boolean) ||
    errors.tags.some(Boolean),
  );
}

export function toWorkflowRequest(
  values: VpcAndMoreValues,
  zoneNames: readonly string[],
): VpcWorkflowRequest {
  const layout = layoutOf(values, zoneNames);
  return {
    namePrefix: layout.namePrefix,
    cidrBlock: values.cidrBlock.trim(),
    tenancy: values.tenancy,
    encryptionControl: values.encryptionControl,
    availabilityZones: [...layout.zones],
    publicSubnetCidrs: [...layout.publicSubnetCidrs],
    privateSubnetCidrs: [...layout.privateSubnetCidrs],
    natGateways: layout.natGateways,
    vpcEndpoints: values.vpcEndpoints,
    ipv6: layout.ipv6,
    egressOnlyInternetGateway: layout.egressOnlyInternetGateway,
    dnsHostnames: values.dnsResolution && values.dnsHostnames,
    dnsResolution: values.dnsResolution,
    tags: toTags(values.tags),
  };
}
