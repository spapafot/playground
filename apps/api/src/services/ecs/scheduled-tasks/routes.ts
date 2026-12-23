import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  MAX_ARN_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  NAME_CHARACTERS,
} from '../../eventbridge/schemas.js';
import { containerOverrideSchema, networkInputSchema } from '../ecs-common.js';
import type { EcsContext } from '../ecs-context.js';
import {
  createScheduledTask,
  getScheduledTask,
  listScheduledTasks,
  updateScheduledTask,
} from './scheduled-tasks-service.js';

const MAX_RULE_NAME_LENGTH = 64;
const MAX_SCHEDULE_EXPRESSION_LENGTH = 256;
const MAX_TASK_DEFINITION_LENGTH = 512;
// An EventBridge target starts at most 10 tasks
const MAX_TASK_COUNT = 10;

const scheduledTaskSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  scheduleExpression: z
    .string()
    .max(MAX_SCHEDULE_EXPRESSION_LENGTH)
    .regex(/^(rate|cron)\(.+\)$/, 'Schedules look like rate(5 minutes) or cron(0 12 * * ? *)'),
  taskDefinition: z.string().trim().min(1).max(MAX_TASK_DEFINITION_LENGTH),
  taskCount: z.int().min(1).max(MAX_TASK_COUNT),
  network: networkInputSchema.optional(),
  containerOverrides: z.array(containerOverrideSchema).default([]),
  roleArn: z
    .string()
    .max(MAX_ARN_LENGTH)
    .startsWith('arn:', 'Role ARNs start with "arn:"')
    .optional(),
});

const createScheduledTaskSchema = scheduledTaskSchema.extend({
  ruleName: z
    .string()
    .min(1)
    .max(MAX_RULE_NAME_LENGTH)
    .regex(NAME_CHARACTERS, 'Rule names use letters, numbers, ., - and _'),
});

const SCHEDULED_TASKS_PATH = '/clusters/:cluster/scheduled-tasks';
const SCHEDULED_TASK_PATH = `${SCHEDULED_TASKS_PATH}/:rule`;

/**
 * The EventBridge schedules that run tasks on a cluster. Deleting one, or turning it on or off,
 * needs nothing of ECS: the web calls the EventBridge routes for that.
 */
export function createScheduledTasksRoutes(context: EcsContext): Hono {
  const routes = new Hono();

  routes.get(SCHEDULED_TASKS_PATH, async (c) =>
    c.json({ scheduledTasks: await listScheduledTasks(context, c.req.param('cluster')) }),
  );

  routes.post(SCHEDULED_TASKS_PATH, validate('json', createScheduledTaskSchema), async (c) => {
    const { ruleName, ...input } = c.req.valid('json');
    const scheduledTask = await createScheduledTask(
      context,
      c.req.param('cluster'),
      ruleName,
      input,
    );
    return c.json({ scheduledTask }, 201);
  });

  routes.get(SCHEDULED_TASK_PATH, async (c) => {
    const { cluster, rule } = c.req.param();
    return c.json({ scheduledTask: await getScheduledTask(context, cluster, rule) });
  });

  routes.put(SCHEDULED_TASK_PATH, validate('json', scheduledTaskSchema), async (c) => {
    const { cluster, rule } = c.req.param();
    return c.json({
      scheduledTask: await updateScheduledTask(context, cluster, rule, c.req.valid('json')),
    });
  });

  return routes;
}
