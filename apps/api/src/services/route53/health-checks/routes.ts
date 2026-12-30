import {
  HealthCheckRegion,
  HealthCheckType,
  InsufficientDataHealthStatus,
} from '@aws-sdk/client-route-53';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import type { HealthCheckSourcesService } from './health-check-sources-service.js';
import type { HealthChecksService } from './health-checks-service.js';
import type { HealthStatusService } from './health-status-service.js';

const NO_CONTENT = 204;
const CREATED = 201;
const MAX_PORT = 65_535;
const MAX_NAME_LENGTH = 256;
const MIN_SOURCE_SUBNETS = 2;

const settingsSchema = z.object({
  type: z.enum(HealthCheckType),
  isPrivateEndpoint: z.boolean().default(false),
  healthCheckSourceId: z.string().min(1).nullable().default(null),
  ipAddress: z.string().min(1).nullable().default(null),
  domainName: z.string().min(1).nullable().default(null),
  port: z.int().min(1).max(MAX_PORT).nullable().default(null),
  path: z.string().min(1).nullable().default(null),
  searchString: z.string().min(1).nullable().default(null),
  requestInterval: z.int().nullable().default(null),
  failureThreshold: z.int().nullable().default(null),
  measuresLatency: z.boolean().default(false),
  sendsServerName: z.boolean().default(false),
  regions: z.array(z.enum(HealthCheckRegion)).default([]),
  isInverted: z.boolean().default(false),
  isDisabled: z.boolean().default(false),
  childHealthCheckIds: z.array(z.string().min(1)).default([]),
  healthThreshold: z.int().min(0).nullable().default(null),
  alarm: z
    .object({ name: z.string().min(1), region: z.string().min(1) })
    .nullable()
    .default(null),
  insufficientDataStatus: z.enum(InsufficientDataHealthStatus).nullable().default(null),
});
const nameSchema = z.string().min(1).max(MAX_NAME_LENGTH).nullable();
const namedSettingsSchema = z.object({
  name: nameSchema,
  settings: settingsSchema,
});
const createSchema = z.object({
  settings: settingsSchema,
  tags: z.record(z.string().min(1), z.string()).default({}),
});
const switchesSchema = z
  .object({ isInverted: z.boolean(), isDisabled: z.boolean() })
  .partial()
  .refine((switches) => Object.keys(switches).length > 0, 'Expected a setting to change');
const createSourceSchema = z.object({
  name: nameSchema.default(null),
  vpcId: z.string().min(1),
  subnets: z
    .array(
      z.object({
        subnetId: z.string().min(1),
        availabilityZoneId: z.string().min(1),
        securityGroupIds: z.array(z.string().min(1)).min(1, 'Choose a security group'),
      }),
    )
    .min(MIN_SOURCE_SUBNETS, 'Choose at least two subnets'),
});

export function createHealthCheckRoutes(
  healthChecks: HealthChecksService,
  statuses: HealthStatusService,
  sources: HealthCheckSourcesService,
) {
  return new Hono()
    .get('/health-checks', async (context) =>
      context.json({ healthChecks: await healthChecks.listHealthChecks() }),
    )
    .post('/health-checks', validate('json', createSchema), async (context) => {
      const healthCheck = await healthChecks.createHealthCheck(context.req.valid('json'));
      return context.json({ healthCheck }, CREATED);
    })
    .get('/health-check-statuses', async (context) =>
      context.json({ statuses: await statuses.listStatuses() }),
    )
    .get('/health-checks/:healthCheckId', async (context) =>
      context.json({
        healthCheck: await healthChecks.getHealthCheck(context.req.param('healthCheckId')),
      }),
    )
    .put(
      '/health-checks/:healthCheckId',
      validate('json', namedSettingsSchema.extend({ loaded: namedSettingsSchema })),
      async (context) => {
        await healthChecks.updateHealthCheck(
          context.req.param('healthCheckId'),
          context.req.valid('json'),
        );
        return context.body(null, NO_CONTENT);
      },
    )
    .put(
      '/health-checks/:healthCheckId/switches',
      validate('json', switchesSchema),
      async (context) => {
        await healthChecks.setSwitches(
          context.req.param('healthCheckId'),
          context.req.valid('json'),
        );
        return context.body(null, NO_CONTENT);
      },
    )
    .delete('/health-checks/:healthCheckId', async (context) => {
      await healthChecks.deleteHealthCheck(context.req.param('healthCheckId'));
      return context.body(null, NO_CONTENT);
    })
    .get('/health-checks/:healthCheckId/checkers', async (context) =>
      context.json({ checkers: await statuses.getCheckers(context.req.param('healthCheckId')) }),
    )
    .get(
      '/health-checks/:healthCheckId/metrics',
      validate('query', metricsQuerySchema),
      async (context) => {
        const window = toMetricWindow(context.req.valid('query'));
        return context.json({
          metrics: await statuses.getMetrics(context.req.param('healthCheckId'), window),
        });
      },
    )
    .get('/health-check-sources', async (context) =>
      context.json({ healthCheckSources: await sources.listSources() }),
    )
    .post('/health-check-sources', validate('json', createSourceSchema), async (context) => {
      const healthCheckSource = await sources.createSource(context.req.valid('json'));
      return context.json({ healthCheckSource }, CREATED);
    })
    .delete('/health-check-sources/:sourceId', async (context) => {
      await sources.deleteSource(context.req.param('sourceId'));
      return context.body(null, NO_CONTENT);
    });
}
