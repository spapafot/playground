import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { tagMapSchema, tagsBodySchema } from '../shared/s3-area-common.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import { storageLensGroupNameSchema } from '../storage-lens/dashboard-settings.js';
import { groupFilterSchema } from './group-filter.js';
import {
  createStorageLensGroup,
  deleteStorageLensGroup,
  getStorageLensGroup,
  setStorageLensGroupTags,
  updateStorageLensGroup,
} from './storage-lens-groups-service.js';

const createGroupSchema = z.object({
  name: storageLensGroupNameSchema,
  filter: groupFilterSchema,
  tags: tagMapSchema.optional(),
});
const updateGroupSchema = z.object({
  filter: groupFilterSchema,
  /** The filter as the page last read it. */
  loaded: groupFilterSchema.optional(),
});
const nameParamSchema = z.object({ name: storageLensGroupNameSchema });

/** Storage Lens groups. There is no list: the emulator doesn't implement ListStorageLensGroups. */
export const createStorageLensGroupsRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .post('/storage-lens-groups', validate('json', createGroupSchema), async (c) => {
      const input = c.req.valid('json');
      await createStorageLensGroup(context, input);
      return c.json({ group: { name: input.name } }, 201);
    })
    .get('/storage-lens-groups/:name', validate('param', nameParamSchema), async (c) =>
      c.json({ group: await getStorageLensGroup(context, c.req.valid('param').name) }),
    )
    .put(
      '/storage-lens-groups/:name',
      validate('param', nameParamSchema),
      validate('json', updateGroupSchema),
      async (c) => {
        const { filter, loaded } = c.req.valid('json');
        await updateStorageLensGroup(context, c.req.valid('param').name, filter, loaded);
        return c.body(null, 204);
      },
    )
    .put(
      '/storage-lens-groups/:name/tags',
      validate('param', nameParamSchema),
      validate('json', tagsBodySchema),
      async (c) => {
        await setStorageLensGroupTags(context, c.req.valid('param').name, c.req.valid('json').tags);
        return c.body(null, 204);
      },
    )
    .delete('/storage-lens-groups/:name', validate('param', nameParamSchema), async (c) => {
      await deleteStorageLensGroup(context, c.req.valid('param').name);
      return c.body(null, 204);
    });
