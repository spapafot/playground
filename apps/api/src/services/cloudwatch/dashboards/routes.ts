import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { DashboardsService } from './dashboards-service.js';

const DASHBOARD_NAME_PATTERN = /^[0-9A-Za-z_-]{1,255}$/;
const MAX_TAG_COUNT = 50;

const createDashboardSchema = z.object({
  name: z
    .string()
    .regex(
      DASHBOARD_NAME_PATTERN,
      'Dashboard names use up to 255 letters, numbers, hyphens and underscores',
    ),
  tags: z
    .record(z.string().min(1), z.string())
    .refine((tags) => Object.keys(tags).length <= MAX_TAG_COUNT, {
      message: `A dashboard can have at most ${MAX_TAG_COUNT} tags`,
    })
    .optional(),
});

const saveDashboardSchema = z.object({ body: z.string().min(1) });

export function createDashboardsRoutes(service: DashboardsService) {
  return new Hono()
    .get('/dashboards', async (context) =>
      context.json({ dashboards: await service.listDashboards() }),
    )
    .post('/dashboards', validate('json', createDashboardSchema), async (context) =>
      context.json({ dashboard: await service.createDashboard(context.req.valid('json')) }, 201),
    )
    .get('/dashboards/:name', async (context) =>
      context.json({ dashboard: await service.getDashboard(context.req.param('name')) }),
    )
    .put('/dashboards/:name', validate('json', saveDashboardSchema), async (context) =>
      context.json({
        validationMessages: await service.saveDashboard(
          context.req.param('name'),
          context.req.valid('json').body,
        ),
      }),
    )
    .delete('/dashboards/:name', async (context) => {
      await service.deleteDashboard(context.req.param('name'));
      return context.body(null, 204);
    });
}
