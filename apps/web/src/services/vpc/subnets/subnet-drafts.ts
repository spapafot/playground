import { validateTags, type TagDraft } from '../../../utils/tags';
import {
  CIDR_FORMAT_ERROR,
  cidrsOverlap,
  containsCidr,
  formatIpv4Cidr,
  parseIpv4Cidr,
  validateCidr,
} from '../components/cidr';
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
  cidrBlock: string;
  tags: TagDraft[];
}

export interface SubnetDraftErrors {
  name?: string;
  cidrBlock?: string;
  tags: Array<string | null>;
}

let nextDraftKey = 0;

export function newSubnetDraft(): SubnetDraft {
  nextDraftKey += 1;
  return { key: nextDraftKey, name: '', availabilityZone: null, cidrBlock: '', tags: [] };
}

/** "172.31.0.0/20" for 172.31.0.0/16; a VPC smaller than a /20 keeps its own size. */
export function cidrPlaceholder(vpcCidr: string | null): string {
  const vpc = vpcCidr ? parseIpv4Cidr(vpcCidr) : null;
  if (!vpc) return '10.0.0.0/20';
  return formatIpv4Cidr({ address: vpc.address, prefix: Math.max(vpc.prefix, PLACEHOLDER_PREFIX) });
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
 * in the VPC's block, and that it does not overlap an earlier section. Overlaps with existing
 * subnets are left to the emulator (InvalidSubnet.Conflict).
 */
export function validateSubnetDrafts(
  drafts: readonly SubnetDraft[],
  vpcCidr: string | null,
): SubnetDraftErrors[] {
  return drafts.map((draft, index) => ({
    name: draft.name.length > MAX_SUBNET_NAME_LENGTH ? NAME_TOO_LONG_ERROR : undefined,
    cidrBlock: cidrError(drafts, index, vpcCidr),
    tags: validateTags(draft.tags),
  }));
}

export function hasDraftErrors(errors: readonly SubnetDraftErrors[]): boolean {
  return errors.some(
    (error) =>
      error.name !== undefined || error.cidrBlock !== undefined || error.tags.some(Boolean),
  );
}

export function toNewSubnetInput(draft: SubnetDraft): NewSubnetInput {
  const name = draft.name.trim();
  return {
    name: name || undefined,
    availabilityZone: draft.availabilityZone ?? undefined,
    cidrBlock: draft.cidrBlock.trim(),
    tags: draft.tags.map((tag) => ({ key: tag.key.trim(), value: tag.value })),
  };
}
