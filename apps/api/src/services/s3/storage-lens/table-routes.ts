import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { tagMapSchema, tagsBodySchema } from '../shared/s3-area-common.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import { dashboardNameSchema } from './dashboard-settings.js';
import { tableDashboardSettingsSchema } from './table-dashboard-settings.js';
import {
  createTableDashboard,
  deleteTableDashboard,
  getTableDashboard,
  listTableDashboards,
  setTableDashboardTags,
  updateTableDashboard,
} from './table-storage-lens-service.js';

const createTableDashboardSchema = z.object({
  name: dashboardNameSchema,
  settings: tableDashboardSettingsSchema,
  tags: tagMapSchema.optional(),
});

const updateDashboardSchema = z.object({
  settings: tableDashboardSettingsSchema,
  /** The settings as the page last read them. */
  loaded: tableDashboardSettingsSchema.optional(),
});

/** S3 Storage Lens for Tables dashboards. The emulator records no metrics for them either. */
export const createTableStorageLensRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get('/storage-lens-tables', async (c) =>
      c.json({ dashboards: await listTableDashboards(context) }),
    )
    .post('/storage-lens-tables', validate('json', createTableDashboardSchema), async (c) => {
      const input = c.req.valid('json');
      await createTableDashboard(context, input);
      return c.json({ dashboard: { name: input.name } }, 201);
    })
    .get('/storage-lens-tables/:name', async (c) =>
      c.json({ dashboard: await getTableDashboard(context, c.req.param('name')) }),
    )
    .put('/storage-lens-tables/:name', validate('json', updateDashboardSchema), async (c) => {
      const { settings, loaded } = c.req.valid('json');
      await updateTableDashboard(context, c.req.param('name'), settings, loaded);
      return c.body(null, 204);
    })
    .put('/storage-lens-tables/:name/tags', validate('json', tagsBodySchema), async (c) => {
      await setTableDashboardTags(context, c.req.param('name'), c.req.valid('json').tags);
      return c.body(null, 204);
    })
    .delete('/storage-lens-tables/:name', async (c) => {
      await deleteTableDashboard(context, c.req.param('name'));
      return c.body(null, 204);
    });
