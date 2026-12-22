import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { EcsContext } from '../ecs-context.js';
import { getServiceLogs, getTaskLogs } from './workload-logs-service.js';

const WHOLE_NUMBER_PATTERN = /^\d+$/;
const MAX_EVENTS_LIMIT = 10_000;
const MAX_FILTER_PATTERN_LENGTH = 1024;

const wholeNumberText = z
  .string()
  .regex(WHOLE_NUMBER_PATTERN, 'Expected a whole number')
  .transform(Number);

const logsQuerySchema = z.object({
  containerName: z.string().min(1).optional(),
  filterPattern: z.string().max(MAX_FILTER_PATTERN_LENGTH).optional(),
  startTime: wholeNumberText.optional(),
  endTime: wholeNumberText.optional(),
  nextToken: z.string().min(1).optional(),
  limit: wholeNumberText.pipe(z.number().min(1).max(MAX_EVENTS_LIMIT)).optional(),
});

/** The container logs of a task and of a service, read from CloudWatch Logs. */
export function createWorkloadLogsRoutes(context: EcsContext): Hono {
  const routes = new Hono();

  routes.get('/clusters/:cluster/tasks/:task/logs', validate('query', logsQuerySchema), async (c) =>
    c.json(
      await getTaskLogs(context, c.req.param('cluster'), c.req.param('task'), c.req.valid('query')),
    ),
  );

  routes.get(
    '/clusters/:cluster/services/:service/logs',
    validate('query', logsQuerySchema),
    async (c) =>
      c.json(
        await getServiceLogs(
          context,
          c.req.param('cluster'),
          c.req.param('service'),
          c.req.valid('query'),
        ),
      ),
  );

  return routes;
}
