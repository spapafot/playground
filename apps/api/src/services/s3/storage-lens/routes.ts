import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { tagMapSchema, tagsBodySchema } from '../shared/s3-area-common.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import { dashboardSettingsSchema } from './dashboard-settings.js';
import {
  createDashboard,
  deleteDashboard,
  getDashboard,
  listDashboards,
  setDashboardTags,
  updateDashboard,
} from './storage-lens-service.js';

const DASHBOARD_NAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

const createDashboardSchema = z.object({
  name: z.string().regex(DASHBOARD_NAME_PATTERN),
  settings: dashboardSettingsSchema,
  tags: tagMapSchema.optional(),
});

/** Storage Lens dashboards. They are configurations only: the emulator records no metrics. */
export const createStorageLensRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get('/storage-lens', async (c) => c.json({ dashboards: await listDashboards(context) }))
    .post('/storage-lens', validate('json', createDashboardSchema), async (c) => {
      const input = c.req.valid('json');
      await createDashboard(context, input);
      return c.json({ dashboard: { name: input.name } }, 201);
    })
    .get('/storage-lens/:name', async (c) =>
      c.json({ dashboard: await getDashboard(context, c.req.param('name')) }),
    )
    .put(
      '/storage-lens/:name',
      validate('json', z.object({ settings: dashboardSettingsSchema })),
      async (c) => {
        await updateDashboard(context, c.req.param('name'), c.req.valid('json').settings);
        return c.body(null, 204);
      },
    )
    .put('/storage-lens/:name/tags', validate('json', tagsBodySchema), async (c) => {
      await setDashboardTags(context, c.req.param('name'), c.req.valid('json').tags);
      return c.body(null, 204);
    })
    .delete('/storage-lens/:name', async (c) => {
      await deleteDashboard(context, c.req.param('name'));
      return c.body(null, 204);
    });
