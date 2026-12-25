import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import type { EventBridgeAreaRoutes } from '../eventbridge-context.js';
import {
  MAX_ARN_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  NAME_CHARACTERS,
  replaceTagsSchema,
  tagsSchema,
} from '../schemas.js';
import {
  createScheduleGroup,
  deleteScheduleGroup,
  getScheduleGroup,
  listScheduleGroups,
  setScheduleGroupTags,
} from './schedule-group-service.js';
import {
  createSchedule,
  deleteSchedule,
  getSchedule,
  listSchedules,
  setScheduleState,
  updateSchedule,
} from './schedule-service.js';
import { loadedScheduleTargetSchema, scheduleTargetSchema } from './schedule-target.js';

const MAX_NAME_LENGTH = 64;
const MAX_EXPRESSION_LENGTH = 256;
const MAX_TIME_ZONE_LENGTH = 50;
const MAX_FLEXIBLE_WINDOW_MINUTES = 1440;
const SCHEDULE_PATH = '/schedules/:group/:name';

const nameSchema = z
  .string()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .regex(NAME_CHARACTERS, 'Names use letters, numbers, ., - and _');

const scheduleFields = {
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  scheduleExpression: z
    .string()
    .max(MAX_EXPRESSION_LENGTH)
    .regex(/^(at|rate|cron)\(.+\)$/, 'Schedule expressions are at(...), rate(...) or cron(...)'),
  timeZone: z.string().min(1).max(MAX_TIME_ZONE_LENGTH),
  startAt: z.iso.datetime().optional(),
  endAt: z.iso.datetime().optional(),
  flexibleWindowMinutes: z.int().min(1).max(MAX_FLEXIBLE_WINDOW_MINUTES).nullable(),
  state: z.enum(['ENABLED', 'DISABLED']),
  actionAfterCompletion: z.enum(['NONE', 'DELETE']),
  kmsKeyArn: z.string().min(1).max(MAX_ARN_LENGTH).optional(),
  target: scheduleTargetSchema,
};

const createScheduleSchema = z.object({
  ...scheduleFields,
  name: nameSchema,
  groupName: nameSchema,
});
const updateScheduleSchema = editBody(
  scheduleFields,
  z.object({
    description: z.string().optional(),
    scheduleExpression: z.string(),
    timeZone: z.string(),
    startAt: z.string().optional(),
    endAt: z.string().optional(),
    flexibleWindowMinutes: z.number().nullable(),
    state: z.enum(['ENABLED', 'DISABLED']),
    actionAfterCompletion: z.enum(['NONE', 'DELETE']),
    kmsKeyArn: z.string().optional(),
    target: loadedScheduleTargetSchema,
  }),
);
const listSchedulesSchema = z.object({ group: nameSchema.optional() });
/** Unlike the other services, EventBridge Scheduler refuses a tag without a value. */
const groupTagsSchema = tagsSchema.refine(
  (tags) => Object.values(tags).every((value) => value !== ''),
  'Every tag of a schedule group needs a value.',
);
const createGroupSchema = z.object({ name: nameSchema, tags: groupTagsSchema.default({}) });
const replaceGroupTagsSchema = replaceTagsSchema.extend({ tags: groupTagsSchema });

export const createSchedulerRoutes: EventBridgeAreaRoutes = (eventbridge) =>
  new Hono()
    .get('/schedules', validate('query', listSchedulesSchema), async (context) =>
      context.json({
        schedules: await listSchedules(eventbridge, context.req.valid('query').group),
      }),
    )
    .post('/schedules', validate('json', createScheduleSchema), async (context) =>
      context.json({ arn: await createSchedule(eventbridge, context.req.valid('json')) }, 201),
    )
    .get(SCHEDULE_PATH, async (context) =>
      context.json({
        schedule: await getSchedule(
          eventbridge,
          context.req.param('group'),
          context.req.param('name'),
        ),
      }),
    )
    .put(SCHEDULE_PATH, validate('json', updateScheduleSchema), async (context) => {
      const { loaded, ...settings } = context.req.valid('json');
      const { group, name } = context.req.param();
      const arn = await updateSchedule(eventbridge, group, name, settings, loaded);
      return context.json({ arn });
    })
    .delete(SCHEDULE_PATH, async (context) => {
      await deleteSchedule(eventbridge, context.req.param('group'), context.req.param('name'));
      return context.body(null, 204);
    })
    .post(`${SCHEDULE_PATH}/enable`, async (context) => {
      const { group, name } = context.req.param();
      await setScheduleState(eventbridge, group, name, 'ENABLED');
      return context.body(null, 204);
    })
    .post(`${SCHEDULE_PATH}/disable`, async (context) => {
      const { group, name } = context.req.param();
      await setScheduleState(eventbridge, group, name, 'DISABLED');
      return context.body(null, 204);
    })
    .get('/schedule-groups', async (context) =>
      context.json({ scheduleGroups: await listScheduleGroups(eventbridge) }),
    )
    .post('/schedule-groups', validate('json', createGroupSchema), async (context) => {
      const { name, tags } = context.req.valid('json');
      return context.json({ arn: await createScheduleGroup(eventbridge, name, tags) }, 201);
    })
    .get('/schedule-groups/:name', async (context) =>
      context.json({
        scheduleGroup: await getScheduleGroup(eventbridge, context.req.param('name')),
      }),
    )
    .delete('/schedule-groups/:name', async (context) => {
      await deleteScheduleGroup(eventbridge, context.req.param('name'));
      return context.body(null, 204);
    })
    .put(
      '/schedule-groups/:name/tags',
      validate('json', replaceGroupTagsSchema),
      async (context) => {
        await setScheduleGroupTags(
          eventbridge,
          context.req.param('name'),
          context.req.valid('json'),
        );
        return context.body(null, 204);
      },
    );
