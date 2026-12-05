import { TagResourceCommand, UntagResourceCommand } from '@aws-sdk/client-lightsail';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LightsailContext } from '../lightsail-context.js';
import { type LightsailTagInput, toSdkTags } from '../lightsail-mappers.js';
import { tagsInputSchema } from '../lightsail-schemas.js';

const MAX_REMOVED_KEYS = 50;

const replaceTagsSchema = z.object({
  /** Every tag the resource should have after the save (new and changed ones are written). */
  tags: tagsInputSchema,
  /** Keys the resource had before and should no longer have. */
  removedKeys: z.array(z.string().min(1)).max(MAX_REMOVED_KEYS).default([]),
});

/**
 * Saves a resource's tags. Lightsail has no "replace" call: TagResource adds or overwrites and
 * UntagResource removes by key, both by resource name for every resource type.
 */
export async function replaceTags(
  context: LightsailContext,
  resourceName: string,
  tags: readonly LightsailTagInput[],
  removedKeys: readonly string[],
): Promise<void> {
  const keptKeys = new Set(tags.map((tag) => tag.key));
  const keysToRemove = removedKeys.filter((key) => !keptKeys.has(key));
  if (keysToRemove.length > 0) {
    await context
      .lightsail()
      .send(new UntagResourceCommand({ resourceName, tagKeys: keysToRemove }));
  }
  const sdkTags = toSdkTags(tags);
  if (sdkTags) {
    await context.lightsail().send(new TagResourceCommand({ resourceName, tags: sdkTags }));
  }
}

export function createTagsRoutes(context: LightsailContext): Hono {
  return new Hono().put('/tags/:resourceName', validate('json', replaceTagsSchema), async (c) => {
    const { tags, removedKeys } = c.req.valid('json');
    await replaceTags(context, c.req.param('resourceName'), tags, removedKeys);
    return c.body(null, 204);
  });
}
