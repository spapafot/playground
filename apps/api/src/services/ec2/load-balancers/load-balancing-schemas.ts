import { z } from 'zod';

// ELB limits: names of 1-32 characters, 50 tags, keys of 128 and values of 256 characters,
// 16 security groups
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_SECURITY_GROUPS = 16;
const MAX_INSTANCES = 1000;
const MAX_PORT = 65_535;
const MAX_ATTRIBUTE_VALUE_LENGTH = 1024;
const MAX_WEB_ACL_ARN_LENGTH = 2048;

/** a-z, A-Z, 0-9 and hyphens, 1-32 characters, not beginning or ending with a hyphen. */
export const ELB_NAME_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,30}[a-zA-Z0-9])?$/;

export const loadBalancerNameSchema = z
  .string()
  .regex(ELB_NAME_PATTERN, 'Use 1-32 letters, digits or hyphens, not beginning or ending with -');

export const portSchema = z.number().int().min(1).max(MAX_PORT);

export const subnetIdSchema = z
  .string()
  .regex(/^subnet-[0-9a-f]+$/, 'Expected a subnet ID such as subnet-0123abcd');

export const subnetIdsSchema = z.array(subnetIdSchema).min(1, 'Choose at least one subnet');

/** The last one is for internet-facing Application Load Balancers. */
export const ipAddressTypeSchema = z.enum(['ipv4', 'dualstack', 'dualstack-without-public-ipv4']);

export const webAclArnSchema = z
  .string()
  .max(MAX_WEB_ACL_ARN_LENGTH)
  .regex(/^arn:[^:]+:wafv2:[^:]+:\d{12}:regional\/webacl\/.+$/, 'Expected a regional web ACL ARN');

export const securityGroupIdsSchema = z
  .array(z.string().regex(/^sg-[0-9a-f]+$/, 'Expected a security group ID'))
  .max(MAX_SECURITY_GROUPS);

/** What an edit adds and removes: the page can be older than the list it changes. */
export const securityGroupChangesSchema = z.object({
  addedGroupIds: securityGroupIdsSchema.default([]),
  removedGroupIds: securityGroupIdsSchema.default([]),
});

export const subnetChangesSchema = z.object({
  addedSubnetIds: z.array(subnetIdSchema).default([]),
  removedSubnetIds: z.array(subnetIdSchema).default([]),
});

export const instanceIdsSchema = z
  .array(z.string().regex(/^i-[0-9a-f]+$/, 'Expected an instance ID such as i-0123abcd'))
  .max(MAX_INSTANCES);

/** The characters that Elastic Load Balancing and the Recycle Bin accept in a tag. */
export const TAG_TEXT_PATTERN = /^[\p{L}\p{Z}\p{N}_.:/=+\-@]*$/u;
export const TAG_TEXT_MESSAGE = 'Use only letters, numbers, spaces and + - = . _ : / @.';

export const tagsSchema = z
  .array(
    z.object({
      key: z.string().min(1).max(MAX_TAG_KEY_LENGTH).regex(TAG_TEXT_PATTERN, TAG_TEXT_MESSAGE),
      value: z.string().max(MAX_TAG_VALUE_LENGTH).regex(TAG_TEXT_PATTERN, TAG_TEXT_MESSAGE),
    }),
  )
  .max(MAX_TAGS);

export const tagsBodySchema = z.object({ tags: tagsSchema });

/** Load balancer and target group attributes, as ELB names them ("deletion_protection.enabled"). */
export const attributesSchema = z.object({
  attributes: z
    .array(
      z.object({
        key: z.string().regex(/^[a-z0-9_.]+$/, 'Expected an attribute key'),
        value: z.string().max(MAX_ATTRIBUTE_VALUE_LENGTH),
      }),
    )
    .min(1),
});
