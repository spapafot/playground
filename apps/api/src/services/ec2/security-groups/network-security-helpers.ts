import type { ResourceType, TagSpecification } from '@aws-sdk/client-ec2';
import { z } from 'zod';
import type { Ec2Tag } from '../ec2-mappers.js';

// EC2 limits: 50 tags per resource, keys up to 128 characters, values up to 256
const MAX_TAGS = 50;
const MAX_KEY_LENGTH = 128;
const MAX_VALUE_LENGTH = 256;

/** The tags of a create form; shared by the Network & Security areas. */
export const tagListSchema = z
  .array(
    z.object({
      key: z.string().min(1).max(MAX_KEY_LENGTH),
      value: z.string().max(MAX_VALUE_LENGTH),
    }),
  )
  .max(MAX_TAGS)
  .refine((tags) => new Set(tags.map((tag) => tag.key)).size === tags.length, {
    message: 'Tag keys must be unique',
  })
  .default([]);

/** TagSpecifications for a create call, or undefined when there are no tags. */
export function toTagSpecifications(
  resourceType: ResourceType,
  tags: readonly Ec2Tag[],
): TagSpecification[] | undefined {
  if (tags.length === 0) return undefined;
  return [
    {
      ResourceType: resourceType,
      Tags: tags.map((tag) => ({ Key: tag.key, Value: tag.value })),
    },
  ];
}

/**
 * An error shaped like an EC2 error, so the API error mapper gives it the same status and code
 * as the emulator's own errors.
 */
export function ec2Error(name: string, message: string, httpStatusCode: number): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}
