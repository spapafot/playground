import { MetricName } from '@aws-sdk/client-lightsail';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LightsailContext } from '../lightsail-context.js';
import { resourceNameSchema } from '../lightsail-schemas.js';
import { METRIC_RANGE_IDS, metricWindow } from '../storage/metric-ranges.js';
import { deleteAlarm, listAlarms, createAlarm, testAlarm } from './alarms-service.js';
import {
  createContactMethod,
  deleteContactMethod,
  listContactMethods,
  sendEmailVerification,
} from './contact-methods-service.js';
import { getInstanceMetric, INSTANCE_METRIC_NAMES } from './instance-metrics-service.js';

// Lightsail evaluates alarms every 5 minutes, over at most 24 hours
export const MAX_EVALUATION_PERIODS = 288;
// E.164: a plus, the country code and at most 15 digits in all
// Lightsail's rule and the form's. Zod's own is narrower: it refuses "a&b@example.com"
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164_PATTERN = /^\+[1-9]\d{1,14}$/;

const ALARM_STATES = ['OK', 'ALARM', 'INSUFFICIENT_DATA'] as const;
const CONTACT_PROTOCOLS = ['Email', 'SMS'] as const;
const METRIC_NAMES = Object.values(MetricName) as [MetricName, ...MetricName[]];

const uniqueList = <Item extends string>(items: readonly Item[]) =>
  new Set(items).size === items.length;

const metricsQuerySchema = z.object({
  metric: z.enum(INSTANCE_METRIC_NAMES),
  range: z.enum(METRIC_RANGE_IDS).default('1d'),
});

const alarmsQuerySchema = z.object({ resource: z.string().min(1).optional() });

const putAlarmSchema = z
  .object({
    alarmName: resourceNameSchema,
    metricName: z.enum(METRIC_NAMES),
    monitoredResourceName: resourceNameSchema,
    comparisonOperator: z.enum([
      'GreaterThanOrEqualToThreshold',
      'GreaterThanThreshold',
      'LessThanThreshold',
      'LessThanOrEqualToThreshold',
    ]),
    threshold: z.number().finite(),
    evaluationPeriods: z.number().int().min(1).max(MAX_EVALUATION_PERIODS),
    datapointsToAlarm: z.number().int().min(1).optional(),
    treatMissingData: z.enum(['breaching', 'notBreaching', 'ignore', 'missing']).default('missing'),
    contactProtocols: z
      .array(z.enum(CONTACT_PROTOCOLS))
      .refine(uniqueList, { message: 'List each protocol once' })
      .default([]),
    notificationTriggers: z
      .array(z.enum(ALARM_STATES))
      .refine(uniqueList, { message: 'List each state once' })
      .default([]),
    notificationEnabled: z.boolean().default(true),
  })
  .refine(
    (alarm) =>
      alarm.datapointsToAlarm === undefined || alarm.datapointsToAlarm <= alarm.evaluationPeriods,
    { path: ['datapointsToAlarm'], message: 'At most the number of evaluation periods' },
  );

const testAlarmSchema = z.object({ state: z.enum(ALARM_STATES) });

const createContactMethodSchema = z.discriminatedUnion('protocol', [
  z.object({
    protocol: z.literal('Email'),
    contactEndpoint: z.string().regex(EMAIL_PATTERN, 'Enter an email address'),
  }),
  z.object({
    protocol: z.literal('SMS'),
    contactEndpoint: z
      .string()
      .regex(E164_PATTERN, 'Enter the number in E.164 format, such as +15555550100'),
  }),
]);

const protocolParamSchema = z.object({ protocol: z.enum(CONTACT_PROTOCOLS) });

/**
 * Instance metrics, alarms and the contacts alarm notifications go to. The instances area owns
 * the other /instances/:name routes.
 */
export function createMonitoringRoutes(context: LightsailContext): Hono {
  const routes = new Hono();

  routes.get('/instances/:name/metrics', validate('query', metricsQuerySchema), async (c) => {
    const { metric, range } = c.req.valid('query');
    const window = metricWindow(range);
    const series = await getInstanceMetric(context, c.req.param('name'), metric, window);
    return c.json({
      metrics: [series],
      startTime: window.startTime.toISOString(),
      endTime: window.endTime.toISOString(),
    });
  });

  routes.get('/alarms', validate('query', alarmsQuerySchema), async (c) =>
    c.json({ alarms: await listAlarms(context, c.req.valid('query').resource) }),
  );

  routes.post('/alarms', validate('json', putAlarmSchema), async (c) => {
    const alarm = await createAlarm(context, c.req.valid('json'));
    return c.json({ alarm }, 201);
  });

  routes.delete('/alarms/:name', async (c) => {
    await deleteAlarm(context, c.req.param('name'));
    return c.body(null, 204);
  });

  routes.post('/alarms/:name/test', validate('json', testAlarmSchema), async (c) => {
    await testAlarm(context, c.req.param('name'), c.req.valid('json').state);
    return c.body(null, 204);
  });

  routes.get('/contact-methods', async (c) =>
    c.json({ contactMethods: await listContactMethods(context) }),
  );

  routes.post('/contact-methods', validate('json', createContactMethodSchema), async (c) => {
    const { protocol, contactEndpoint } = c.req.valid('json');
    const contactMethod = await createContactMethod(context, protocol, contactEndpoint);
    return c.json({ contactMethod }, 201);
  });

  routes.post('/contact-methods/verify', async (c) => {
    await sendEmailVerification(context);
    return c.body(null, 204);
  });

  routes.delete('/contact-methods/:protocol', validate('param', protocolParamSchema), async (c) => {
    await deleteContactMethod(context, c.req.valid('param').protocol);
    return c.body(null, 204);
  });

  return routes;
}
