import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import type { AmplifyAreaRoutes } from '../amplify-context.js';
import { appParamsSchema, emailSchema } from '../hosting/route-params.js';
import { generateAccessLogs } from './access-logs-service.js';
import {
  ALARM_COMPARISON_OPERATORS,
  ALARM_METRICS,
  ALARM_PERIODS,
  createAlarm,
  deleteAlarms,
  listAlarms,
  listAlarmTopics,
} from './alarms-service.js';
import { getAppMetrics } from './metrics-service.js';

const MAX_ALARM_NAME_LENGTH = 255;
/** DescribeAlarms and DeleteAlarms take at most 100 names. */
const MAX_ALARM_NAMES = 100;
const MAX_ALARM_EMAILS = 20;
const MS_PER_SECOND = 1000;
/** CloudWatch evaluates an alarm over at most seven days. */
const MAX_EVALUATION_SECONDS = 7 * 24 * 60 * 60;
/** "You can access logs for any two week period". */
const MAX_ACCESS_LOG_RANGE_MS = 14 * 24 * 60 * 60 * MS_PER_SECOND;
const MAX_DOMAIN_LENGTH = 255;

// Alarm names may hold any printable character
const ALARM_NAME_PATTERN = /^[^\p{Cc}]+$/u;
const SNS_TOPIC_ARN_PATTERN = /^arn:aws:sns:[a-z0-9-]+:\d{12}:[A-Za-z0-9_-]{1,256}(\.fifo)?$/;

const alarmName = z
  .string()
  .trim()
  .min(1)
  .max(MAX_ALARM_NAME_LENGTH)
  .regex(ALARM_NAME_PATTERN, 'Alarm names cannot contain control characters');

export const createAlarmSchema = z
  .object({
    alarmName,
    metricName: z.enum(ALARM_METRICS),
    comparisonOperator: z.enum(ALARM_COMPARISON_OPERATORS),
    threshold: z.number(),
    evaluationPeriods: z.number().int().min(1),
    period: z.literal(ALARM_PERIODS),
    notification: z.discriminatedUnion('type', [
      z.object({
        type: z.literal('NEW'),
        emails: z.array(emailSchema).min(1).max(MAX_ALARM_EMAILS),
      }),
      z.object({
        type: z.literal('EXISTING'),
        topicArn: z.string().regex(SNS_TOPIC_ARN_PATTERN, 'Choose an SNS topic'),
      }),
    ]),
  })
  .refine((input) => input.evaluationPeriods * input.period <= MAX_EVALUATION_SECONDS, {
    message: 'The evaluation periods can cover at most seven days',
    path: ['evaluationPeriods'],
  });

export const deleteAlarmsSchema = z.object({
  // As CloudWatch lists them: a trimmed name could be the name of another alarm
  alarmNames: z.array(z.string().min(1).max(MAX_ALARM_NAME_LENGTH)).min(1).max(MAX_ALARM_NAMES),
});

export const accessLogsSchema = z
  .object({
    domainName: z.string().trim().min(1).max(MAX_DOMAIN_LENGTH),
    startTime: z.iso.datetime({ offset: true }),
    endTime: z.iso.datetime({ offset: true }),
  })
  .transform((input) => ({
    domainName: input.domainName,
    startTime: new Date(input.startTime),
    endTime: new Date(input.endTime),
  }))
  .refine((input) => input.endTime > input.startTime, {
    message: 'The end must be after the start',
    path: ['endTime'],
  })
  .refine(
    (input) => input.endTime.getTime() - input.startTime.getTime() <= MAX_ACCESS_LOG_RANGE_MS,
    { message: 'Choose a range of at most two weeks', path: ['endTime'] },
  );

/** Monitoring: Access logs, Alarms and Metrics. */
export const createMonitoringRoutes: AmplifyAreaRoutes = (context) =>
  new Hono()
    .get('/apps/:appId/alarms', validate('param', appParamsSchema), async (c) =>
      c.json({ alarms: await listAlarms(context, c.req.valid('param').appId) }),
    )
    .post(
      '/apps/:appId/alarms',
      validate('param', appParamsSchema),
      validate('json', createAlarmSchema),
      async (c) =>
        c.json(
          { alarm: await createAlarm(context, c.req.valid('param').appId, c.req.valid('json')) },
          201,
        ),
    )
    .delete(
      '/apps/:appId/alarms',
      validate('param', appParamsSchema),
      validate('json', deleteAlarmsSchema),
      async (c) => {
        await deleteAlarms(context, c.req.valid('param').appId, c.req.valid('json').alarmNames);
        return c.body(null, 204);
      },
    )
    .get('/apps/:appId/alarm-topics', validate('param', appParamsSchema), async (c) =>
      c.json({ topics: await listAlarmTopics(context) }),
    )
    .get(
      '/apps/:appId/metrics',
      validate('param', appParamsSchema),
      validate('query', metricsQuerySchema),
      async (c) =>
        c.json({
          metrics: await getAppMetrics(
            context,
            c.req.valid('param').appId,
            toMetricWindow(c.req.valid('query')),
          ),
        }),
    )
    .post(
      '/apps/:appId/access-logs',
      validate('param', appParamsSchema),
      validate('json', accessLogsSchema),
      async (c) => {
        const accessLogs = await generateAccessLogs(
          context,
          c.req.valid('param').appId,
          c.req.valid('json'),
        );
        return c.json({ accessLogs: accessLogs.entries, csv: accessLogs.csv });
      },
    );
