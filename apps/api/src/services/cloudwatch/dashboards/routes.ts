import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { DashboardsService } from './dashboards-service.js';

const DASHBOARD_NAME_PATTERN = /^[0-9A-Za-z_-]{1,255}$/;
const MAX_TAG_COUNT = 50;
/** The largest dashboard body CloudWatch (and the emulator) stores: 1 MB. */
const MAX_BODY_BYTES = 1_048_576;

const dashboardName = z
  .string()
  .regex(
    DASHBOARD_NAME_PATTERN,
    'Dashboard names use up to 255 letters, numbers, hyphens and underscores',
  );

function isJsonObject(text: string): boolean {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

const boundedBody = z
  .string()
  .min(1)
  .refine((text) => new TextEncoder().encode(text).length <= MAX_BODY_BYTES, {
    message: 'The dashboard body can be at most 1 MB',
  });

const dashboardBody = boundedBody.refine(isJsonObject, {
  message: 'The dashboard body must be a JSON object',
});

const createDashboardSchema = z.object({
  name: dashboardName,
  tags: z
    .record(z.string().min(1), z.string())
    .refine((tags) => Object.keys(tags).length <= MAX_TAG_COUNT, {
      message: `A dashboard can have at most ${MAX_TAG_COUNT} tags`,
    })
    .optional(),
  body: dashboardBody.optional(),
});

// Saving leaves the JSON check to CloudWatch, which answers with its own validation message
const saveDashboardSchema = z.object({ body: boundedBody, loaded: z.string().optional() });
const renameDashboardSchema = z.object({ newName: dashboardName });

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
    .put('/dashboards/:name', validate('json', saveDashboardSchema), async (context) => {
      const { body, loaded } = context.req.valid('json');
      return context.json({
        validationMessages: await service.saveDashboard(context.req.param('name'), body, loaded),
      });
    })
    .post('/dashboards/:name/rename', validate('json', renameDashboardSchema), async (context) =>
      context.json({
        dashboard: await service.renameDashboard(
          context.req.param('name'),
          context.req.valid('json').newName,
        ),
      }),
    )
    .delete('/dashboards/:name', async (context) => {
      await service.deleteDashboard(context.req.param('name'));
      return context.body(null, 204);
    });
}
