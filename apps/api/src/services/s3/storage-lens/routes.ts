import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { tagMapSchema, tagsBodySchema } from '../shared/s3-area-common.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import { dashboardNameSchema, dashboardSettingsSchema } from './dashboard-settings.js';
import {
  createDashboard,
  deleteDashboard,
  getDashboard,
  listDashboards,
  setDashboardTags,
  updateDashboard,
} from './storage-lens-service.js';

const createDashboardSchema = z.object({
  name: dashboardNameSchema,
  settings: dashboardSettingsSchema,
  tags: tagMapSchema.optional(),
});

const updateDashboardSchema = z.object({
  settings: dashboardSettingsSchema,
  /** The settings as the page last read them. */
  loaded: dashboardSettingsSchema.optional(),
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
    .put('/storage-lens/:name', validate('json', updateDashboardSchema), async (c) => {
      const { settings, loaded } = c.req.valid('json');
      await updateDashboard(context, c.req.param('name'), settings, loaded);
      return c.body(null, 204);
    })
    .put('/storage-lens/:name/tags', validate('json', tagsBodySchema), async (c) => {
      await setDashboardTags(context, c.req.param('name'), c.req.valid('json').tags);
      return c.body(null, 204);
    })
    .delete('/storage-lens/:name', async (c) => {
      await deleteDashboard(context, c.req.param('name'));
      return c.body(null, 204);
    });
