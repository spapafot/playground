import { validateTags, type TagDraft } from '../../../utils/tags';
import {
  CIDR_FORMAT_ERROR,
  cidrsOverlap,
  containsCidr,
  formatIpv4Cidr,
  parseIpv4Cidr,
  validateCidr,
} from '../components/cidr';
import { normalizeIpv6Cidr, validateSubnetIpv6Cidr } from '../components/ipv6-cidr';
import type { NewSubnetInput } from './subnet-types';

/** The console's "The name can be up to 256 characters long." */
export const MAX_SUBNET_NAME_LENGTH = 256;
/** The placeholder's prefix: the VPC block with a /20, as captured ("172.31.0.0/20"). */
const PLACEHOLDER_PREFIX = 20;

export const NAME_TOO_LONG_ERROR = 'The name can be up to 256 characters long.';
export const CIDR_REQUIRED_ERROR = 'Enter an IPv4 CIDR block.';

/** One "Subnet <i> of <n>" section of Create subnet. */
export interface SubnetDraft {
  /** Stable React key; sections can be removed from the middle. */
  key: number;
  name: string;
  /** null is "No preference". */
  availabilityZone: string | null;
  /** The VPC block the subnet's block lies in; null is the VPC's primary block. */
  vpcCidrBlock: string | null;
  cidrBlock: string;
  /** null leaves the subnet without IPv6. */
  vpcIpv6CidrBlock: string | null;
  ipv6CidrBlock: string;
  tags: TagDraft[];
}

/** The VPC's associated blocks, the primary IPv4 block first. */
export interface VpcBlocks {
  ipv4: readonly string[];
  ipv6: readonly string[];
}

export interface SubnetDraftErrors {
  name?: string;
  cidrBlock?: string;
  ipv6CidrBlock?: string;
  tags: Array<string | null>;
}

let nextDraftKey = 0;

export function newSubnetDraft(): SubnetDraft {
  nextDraftKey += 1;
  return {
    key: nextDraftKey,
    name: '',
    availabilityZone: null,
    vpcCidrBlock: null,
    cidrBlock: '',
    vpcIpv6CidrBlock: null,
    ipv6CidrBlock: '',
    tags: [],
  };
}

/** "172.31.0.0/20" for 172.31.0.0/16; a VPC smaller than a /20 keeps its own size. */
export function cidrPlaceholder(vpcCidr: string | null): string {
  const vpc = vpcCidr ? parseIpv4Cidr(vpcCidr) : null;
  if (!vpc) return '10.0.0.0/20';
  return formatIpv4Cidr({ address: vpc.address, prefix: Math.max(vpc.prefix, PLACEHOLDER_PREFIX) });
}

/** The VPC block of the section: the chosen one, or the primary. */
export function chosenVpcCidr(draft: SubnetDraft, blocks: VpcBlocks): string | null {
  return draft.vpcCidrBlock ?? blocks.ipv4[0] ?? null;
}

function ipv6CidrError(drafts: readonly SubnetDraft[], index: number): string | undefined {
  const draft = drafts[index];
  if (!draft?.vpcIpv6CidrBlock) return undefined;
  const error = validateSubnetIpv6Cidr(draft.ipv6CidrBlock, draft.vpcIpv6CidrBlock);
  if (error) return error;
  const normalized = normalizeIpv6Cidr(draft.ipv6CidrBlock);
  const sameBlock = drafts
    .slice(0, index)
    .findIndex(
      (other) =>
        other.vpcIpv6CidrBlock !== null && normalizeIpv6Cidr(other.ipv6CidrBlock) === normalized,
    );
  return sameBlock >= 0 ? `Subnet ${sameBlock + 1} uses this CIDR block.` : undefined;
}

function cidrError(
  drafts: readonly SubnetDraft[],
  index: number,
  vpcCidr: string | null,
): string | undefined {
  const text = drafts[index]?.cidrBlock.trim() ?? '';
  if (!text) return CIDR_REQUIRED_ERROR;
  const formatError = validateCidr(text);
  const cidr = parseIpv4Cidr(text);
  if (formatError || !cidr) return formatError ?? CIDR_FORMAT_ERROR;
  const vpc = vpcCidr ? parseIpv4Cidr(vpcCidr) : null;
  if (vpc && !containsCidr(vpc, cidr)) {
    return `The subnet CIDR block must be within the VPC CIDR block ${vpcCidr}.`;
  }
  const overlapping = drafts.slice(0, index).findIndex((other) => {
    const otherCidr = parseIpv4Cidr(other.cidrBlock);
    return otherCidr !== null && cidrsOverlap(otherCidr, cidr);
  });
  if (overlapping >= 0) {
    return `This CIDR block overlaps with the CIDR block of subnet ${overlapping + 1}.`;
  }
  return undefined;
}

/**
 * Checks every section before the request: the block's format and size (/16-/28), that it lies
 * in the chosen VPC block, and that it does not overlap an earlier section. Overlaps with existing
 * subnets are left to the emulator (InvalidSubnet.Conflict).
 */
export function validateSubnetDrafts(
  drafts: readonly SubnetDraft[],
  blocks: VpcBlocks,
): SubnetDraftErrors[] {
  return drafts.map((draft, index) => ({
    name: draft.name.length > MAX_SUBNET_NAME_LENGTH ? NAME_TOO_LONG_ERROR : undefined,
    cidrBlock: cidrError(drafts, index, chosenVpcCidr(draft, blocks)),
    ipv6CidrBlock: ipv6CidrError(drafts, index),
    tags: validateTags(draft.tags),
  }));
}

export function hasDraftErrors(errors: readonly SubnetDraftErrors[]): boolean {
  return errors.some(
    (error) =>
      error.name !== undefined ||
      error.cidrBlock !== undefined ||
      error.ipv6CidrBlock !== undefined ||
      error.tags.some(Boolean),
  );
}

export function toNewSubnetInput(draft: SubnetDraft): NewSubnetInput {
  const name = draft.name.trim();
  return {
    name: name || undefined,
    availabilityZone: draft.availabilityZone ?? undefined,
    cidrBlock: draft.cidrBlock.trim(),
    ipv6CidrBlock: draft.vpcIpv6CidrBlock ? normalizeIpv6Cidr(draft.ipv6CidrBlock) : undefined,
    tags: draft.tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
  };
}
