import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  computeSchema,
  containerOverrideSchema,
  networkInputSchema,
  roleArnSchema,
  tagMapSchema,
  tagsBodySchema,
} from '../ecs-common.js';
import type { EcsContext } from '../ecs-context.js';
import {
  FILE_SYSTEM_TYPES,
  getTask,
  listTasks,
  runTask,
  setTaskTags,
  stopTasks,
} from './tasks-service.js';

const MAX_RUN_COUNT = 10;
const MAX_TASK_DEFINITION_LENGTH = 512;
const MAX_GROUP_LENGTH = 255;
const MAX_STOP_REASON_LENGTH = 255;
const MAX_STOP_TASKS = 100;
const MAX_VOLUME_NAME_LENGTH = 255;
// The sizes of a gp3 volume. The emulator accepts any number.
const MIN_VOLUME_SIZE_GIB = 1;
const MAX_VOLUME_SIZE_GIB = 16_384;

const listQuerySchema = z.object({
  desiredStatus: z.enum(['RUNNING', 'STOPPED', 'ANY']).default('RUNNING'),
  serviceName: z.string().min(1).optional(),
});

const launchVolumeSchema = z.object({
  name: z.string().min(1).max(MAX_VOLUME_NAME_LENGTH),
  sizeInGiB: z.number().int().min(MIN_VOLUME_SIZE_GIB).max(MAX_VOLUME_SIZE_GIB),
  fileSystemType: z.enum(FILE_SYSTEM_TYPES),
  deleteOnTermination: z.boolean(),
  infrastructureRoleArn: roleArnSchema.optional(),
});

const runTaskSchema = computeSchema.extend({
  taskDefinition: z.string().trim().min(1).max(MAX_TASK_DEFINITION_LENGTH),
  // RunTask refuses more than 10 tasks per call
  count: z.number().int().min(1).max(MAX_RUN_COUNT),
  group: z.string().trim().min(1).max(MAX_GROUP_LENGTH).optional(),
  network: networkInputSchema.optional(),
  containerOverrides: z.array(containerOverrideSchema).optional(),
  volume: launchVolumeSchema.optional(),
  tags: tagMapSchema.default({}),
});

const stopTasksSchema = z.object({
  taskIds: z.array(z.string().min(1)).min(1).max(MAX_STOP_TASKS),
  reason: z.string().trim().min(1).max(MAX_STOP_REASON_LENGTH).optional(),
});

const TASKS_PATH = '/clusters/:cluster/tasks';
const TASK_PATH = `${TASKS_PATH}/:task`;

/** Tasks inside a cluster (/clusters/:cluster/tasks). */
export function createTasksRoutes(context: EcsContext): Hono {
  const routes = new Hono();

  routes.get(TASKS_PATH, validate('query', listQuerySchema), async (c) => {
    const { desiredStatus, serviceName } = c.req.valid('query');
    const tasks = await listTasks(context, c.req.param('cluster'), desiredStatus, serviceName);
    return c.json({ tasks });
  });

  // Run task: 201 with the started tasks and the failures RunTask reports in its body
  routes.post(TASKS_PATH, validate('json', runTaskSchema), async (c) => {
    const result = await runTask(context, c.req.param('cluster'), c.req.valid('json'));
    return c.json(result, 201);
  });

  routes.post(`${TASKS_PATH}/stop`, validate('json', stopTasksSchema), async (c) => {
    const { taskIds, reason } = c.req.valid('json');
    return c.json(await stopTasks(context, c.req.param('cluster'), taskIds, reason));
  });

  routes.get(TASK_PATH, async (c) =>
    c.json({ task: await getTask(context, c.req.param('cluster'), c.req.param('task')) }),
  );

  routes.put(`${TASK_PATH}/tags`, validate('json', tagsBodySchema), async (c) => {
    await setTaskTags(
      context,
      c.req.param('cluster'),
      c.req.param('task'),
      c.req.valid('json').tags,
    );
    return c.body(null, 204);
  });

  return routes;
}
