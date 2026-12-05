import { z } from 'zod';
import { ipv4CidrSchema, tagsSchema } from '../vpc-ids.js';

/** Request schemas Create VPC and "VPC and more" share. */

const MIN_VPC_PREFIX = 16;
const MAX_VPC_PREFIX = 28;
// A tag value holds up to 256 characters
const MAX_NAME_LENGTH = 256;
const NAME_TAG_KEY = 'Name';

function prefixOf(cidr: string): number {
  return Number(cidr.split('/')[1]);
}

/** A VPC block: an IPv4 CIDR from /16 to /28, as CreateVpc allows. */
export const vpcCidrSchema = ipv4CidrSchema.refine(
  (cidr) => prefixOf(cidr) >= MIN_VPC_PREFIX && prefixOf(cidr) <= MAX_VPC_PREFIX,
  'CIDR block size must be between /16 and /28.',
);

/** Tags besides the Name tag, which every form sends on its own. */
export const otherTagsSchema = tagsSchema.refine(
  (tags) => tags.every((tag) => tag.key !== NAME_TAG_KEY),
  'Send the Name tag as name, not in tags',
);

export const vpcNameSchema = z.string().trim().max(MAX_NAME_LENGTH);

export const tenancySchema = z.enum(['default', 'dedicated']);
