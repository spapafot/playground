import { TagResourceCommand, UntagResourceCommand } from '@aws-sdk/client-lightsail';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { saveTags, type TagMap } from '../../shared/save-tags.js';
import type { LightsailContext } from '../lightsail-context.js';
import { type LightsailTagInput, toSdkTags } from '../lightsail-mappers.js';
import { tagsInputSchema } from '../lightsail-schemas.js';

const replaceTagsSchema = z.object({
  tags: tagsInputSchema,
  /** The tags that the form was opened with. Only the difference between the two is saved. */
  loaded: tagsInputSchema.default([]),
});

type TagsEdit = z.infer<typeof replaceTagsSchema>;

/** A key-only tag has an empty value here, which toSdkTags leaves out again. */
function toTagMap(tags: readonly LightsailTagInput[]): TagMap {
  return Object.fromEntries(tags.map(({ key, value }) => [key, value ?? '']));
}

/**
 * Saves a resource's tags. Lightsail has no "replace" call, and none that reads the tags by
 * resource name: TagResource adds or overwrites and UntagResource removes by key.
 */
export async function replaceTags(
  context: LightsailContext,
  resourceName: string,
  edit: TagsEdit,
): Promise<void> {
  const loaded = toTagMap(edit.loaded);
  await saveTags(
    loaded,
    { tags: toTagMap(edit.tags), loaded },
    {
      remove: (tagKeys) =>
        context.lightsail().send(new UntagResourceCommand({ resourceName, tagKeys })),
      set: (tags) =>
        context.lightsail().send(
          new TagResourceCommand({
            resourceName,
            tags: toSdkTags(Object.entries(tags).map(([key, value]) => ({ key, value }))),
          }),
        ),
    },
  );
}

export function createTagsRoutes(context: LightsailContext): Hono {
  return new Hono().put('/tags/:resourceName', validate('json', replaceTagsSchema), async (c) => {
    await replaceTags(context, c.req.param('resourceName'), c.req.valid('json'));
    return c.body(null, 204);
  });
}
