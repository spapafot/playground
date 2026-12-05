import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { metricDimensions, metricStatistic } from '../metrics/routes.js';
import {
  ALARM_STATES,
  type AlarmsService,
  STATIC_COMPARISON_OPERATORS,
  TREAT_MISSING_DATA_VALUES,
} from './alarms-service.js';

const MAX_NAME_LENGTH = 255;
const MAX_DESCRIPTION_LENGTH = 1024;
/** PutMetricAlarm takes at most five actions per state. */
const MAX_ACTIONS = 5;
/** Alarm periods below a minute are the high-resolution ones. */
const HIGH_RESOLUTION_ALARM_PERIODS = [10, 20, 30];
const SECONDS_PER_MINUTE = 60;
// Names may hold any printable character, slashes included; the web encodes them in the path
const ALARM_NAME_PATTERN = /^[^\p{Cc}]+$/u;

const alarmName = z
  .string()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .regex(ALARM_NAME_PATTERN, 'Alarm names cannot contain control characters');

const alarmPeriod = z
  .number()
  .int()
  .positive()
  .refine(
    (period) => HIGH_RESOLUTION_ALARM_PERIODS.includes(period) || period % SECONDS_PER_MINUTE === 0,
    { message: 'Period must be 10, 20, 30 or a multiple of 60 seconds' },
  );

const actionArns = z.array(z.string().startsWith('arn:')).max(MAX_ACTIONS);

const createAlarmSchema = z
  .object({
    name: alarmName,
    description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
    namespace: z.string().min(1).max(MAX_NAME_LENGTH),
    metricName: z.string().min(1).max(MAX_NAME_LENGTH),
    dimensions: metricDimensions,
    statistic: metricStatistic,
    period: alarmPeriod,
    evaluationPeriods: z.number().int().min(1),
    datapointsToAlarm: z.number().int().min(1),
    threshold: z.number(),
    comparisonOperator: z.enum(STATIC_COMPARISON_OPERATORS),
    treatMissingData: z.enum(TREAT_MISSING_DATA_VALUES),
    actionsEnabled: z.boolean().optional(),
    alarmActions: actionArns,
    okActions: actionArns,
    insufficientDataActions: actionArns,
  })
  .refine((input) => input.datapointsToAlarm <= input.evaluationPeriods, {
    message: 'Datapoints to alarm must be less than or equal to the evaluation periods',
    path: ['datapointsToAlarm'],
  });

const listAlarmsQuery = z.object({ state: z.enum(ALARM_STATES).optional() });
const actionsEnabledSchema = z.object({ enabled: z.boolean() });

export function createAlarmsRoutes(service: AlarmsService) {
  return new Hono()
    .get('/alarms', validate('query', listAlarmsQuery), async (context) =>
      context.json({ alarms: await service.listAlarms(context.req.valid('query').state) }),
    )
    .post('/alarms', validate('json', createAlarmSchema), async (context) =>
      context.json({ alarm: await service.createAlarm(context.req.valid('json')) }, 201),
    )
    .get('/alarms/:name', async (context) =>
      context.json({ alarm: await service.getAlarm(context.req.param('name')) }),
    )
    .delete('/alarms/:name', async (context) => {
      await service.deleteAlarm(context.req.param('name'));
      return context.body(null, 204);
    })
    .put(
      '/alarms/:name/actions-enabled',
      validate('json', actionsEnabledSchema),
      async (context) => {
        await service.setActionsEnabled(
          context.req.param('name'),
          context.req.valid('json').enabled,
        );
        return context.body(null, 204);
      },
    )
    .get('/alarms/:name/history', async (context) =>
      context.json({ items: await service.getAlarmHistory(context.req.param('name')) }),
    );
}
