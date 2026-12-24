import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { createTagsService } from './tags-service.js';

// EC2 limits: 50 tags per resource, keys up to 127 characters, values up to 256
const MAX_TAGS = 50;
const MAX_KEY_LENGTH = 127;
const MAX_VALUE_LENGTH = 256;
/**
 * EC2 resource IDs: a type prefix (i, vol, sg, eipalloc, ...) and a hexadecimal suffix. Reserved
 * Instances have a UUID instead.
 */
const RESOURCE_ID_PATTERN =
  /^(?:[a-z]+(?:-[a-z]+)*-[0-9a-f]+|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

const resourceParam = z.object({
  resourceId: z.string().regex(RESOURCE_ID_PATTERN, 'Expected an EC2 resource ID such as i-0abc'),
});

const tagsSchema = z.object({
  /** The tags that the page showed; without them the resource keeps only `tags`. */
  loaded: z.array(z.object({ key: z.string(), value: z.string() })).optional(),
  tags: z
    .array(
      z.object({
        key: z.string().min(1).max(MAX_KEY_LENGTH),
        value: z.string().max(MAX_VALUE_LENGTH),
      }),
    )
    .max(MAX_TAGS)
    .refine((tags) => new Set(tags.map((tag) => tag.key)).size === tags.length, {
      message: 'Tag keys must be unique',
    }),
});

export function createTagsRoutes(clients: Ec2Context) {
  const service = createTagsService(clients.ec2);
  return new Hono()
    .get('/:resourceId', validate('param', resourceParam), async (context) =>
      context.json({ tags: await service.getTags(context.req.valid('param').resourceId) }),
    )
    .put(
      '/:resourceId',
      validate('param', resourceParam),
      validate('json', tagsSchema),
      async (context) => {
        const { tags, loaded } = context.req.valid('json');
        await service.setTags(context.req.valid('param').resourceId, tags, loaded);
        return context.body(null, 204);
      },
    );
}
