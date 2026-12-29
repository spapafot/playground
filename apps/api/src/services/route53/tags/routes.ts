import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { TagsService } from './tags-service.js';

const NO_CONTENT = 204;

const tagMapSchema = z.record(z.string().min(1).max(128), z.string().max(256));
const resourceSchema = z.object({
  resourceType: z.enum(['hostedzone', 'healthcheck', 'healthchecksource']),
  resourceId: z.string().min(1),
});

export function createTagRoutes(service: TagsService) {
  return new Hono()
    .get('/tags/:resourceType/:resourceId', validate('param', resourceSchema), async (context) => {
      const { resourceType, resourceId } = context.req.valid('param');
      return context.json({ tags: await service.readTags(resourceType, resourceId) });
    })
    .put(
      '/tags/:resourceType/:resourceId',
      validate('param', resourceSchema),
      validate('json', z.object({ tags: tagMapSchema, loaded: tagMapSchema.optional() })),
      async (context) => {
        const { resourceType, resourceId } = context.req.valid('param');
        await service.saveTags(resourceType, resourceId, context.req.valid('json'));
        return context.body(null, NO_CONTENT);
      },
    );
}
