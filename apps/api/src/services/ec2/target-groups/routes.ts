import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import type { Ec2Context } from '../ec2-context.js';
import {
  attributesSchema,
  loadBalancerNameSchema,
  portSchema,
  tagsBodySchema,
  tagsSchema,
} from '../load-balancers/load-balancing-schemas.js';
import { createTargetGroupsService } from './target-groups-service.js';

// ELB limits: thresholds 2-10, timeout 2-120 s, interval 5-300 s, a path of 1024 characters
const MIN_THRESHOLD = 2;
const MAX_THRESHOLD = 10;
const MIN_TIMEOUT = 2;
const MAX_TIMEOUT = 120;
const MIN_INTERVAL = 5;
const MAX_INTERVAL = 300;
const MAX_PATH_LENGTH = 1024;
const MAX_SUCCESS_CODES_LENGTH = 64;
const MAX_TARGET_ID_LENGTH = 256;
const MAX_TARGETS = 500;
const TRAFFIC_PORT = 'traffic-port';

const nameParam = z.object({ name: loadBalancerNameSchema });

const healthCheckShape = {
  /** Only Lambda target groups can turn their health checks off. */
  enabled: z.boolean().optional(),
  protocol: z.enum(['HTTP', 'HTTPS', 'TCP']).optional(),
  port: z
    .union([z.literal(TRAFFIC_PORT), z.string().regex(/^\d{1,5}$/, 'Expected a port')])
    .optional(),
  path: z.string().startsWith('/', 'The path must start with /').max(MAX_PATH_LENGTH).optional(),
  healthyThreshold: z.number().int().min(MIN_THRESHOLD).max(MAX_THRESHOLD),
  unhealthyThreshold: z.number().int().min(MIN_THRESHOLD).max(MAX_THRESHOLD),
  timeout: z.number().int().min(MIN_TIMEOUT).max(MAX_TIMEOUT),
  interval: z.number().int().min(MIN_INTERVAL).max(MAX_INTERVAL),
  successCodes: z.string().min(1).max(MAX_SUCCESS_CODES_LENGTH).optional(),
};
const healthCheckSchema = z
  .object(healthCheckShape)
  .refine((healthCheck) => healthCheck.timeout < healthCheck.interval, {
    message: 'The timeout must be less than the interval',
    path: ['timeout'],
  });

const targetSchema = z.object({
  id: z.string().min(1).max(MAX_TARGET_ID_LENGTH),
  port: portSchema.optional(),
});
const targetsSchema = z.object({ targets: z.array(targetSchema).min(1).max(MAX_TARGETS) });

const createTargetGroupSchema = z
  .object({
    name: loadBalancerNameSchema,
    targetType: z.enum(['instance', 'ip', 'lambda', 'alb']),
    protocol: z.enum(['HTTP', 'HTTPS', 'TCP', 'TLS', 'UDP', 'TCP_UDP', 'GENEVE']).optional(),
    port: portSchema.optional(),
    protocolVersion: z.enum(['HTTP1', 'HTTP2', 'GRPC']).optional(),
    ipAddressType: z.enum(['ipv4', 'ipv6']).optional(),
    vpcId: z
      .string()
      .regex(/^vpc-[0-9a-f]+$/, 'Expected a VPC ID')
      .optional(),
    healthCheck: healthCheckSchema.optional(),
    /** The port of the target control agent: turns the target optimizer on. */
    targetControlPort: portSchema.optional(),
    tags: tagsSchema.default([]),
    targets: z.array(targetSchema).max(MAX_TARGETS).default([]),
  })
  .refine(
    (input) =>
      input.targetType === 'lambda' ||
      (input.protocol !== undefined && input.port !== undefined && input.vpcId !== undefined),
    { message: 'Choose a protocol, port and VPC', path: ['protocol'] },
  );

/** Target groups and their targets; every group is addressed by its name. */
export function createTargetGroupsRoutes(clients: Ec2Context) {
  const service = createTargetGroupsService(clients);
  return new Hono()
    .get('/', async (context) => context.json({ targetGroups: await service.listTargetGroups() }))
    .post('/', validate('json', createTargetGroupSchema), async (context) =>
      context.json(
        { targetGroup: await service.createTargetGroup(context.req.valid('json')) },
        201,
      ),
    )
    .get('/:name', validate('param', nameParam), async (context) =>
      context.json({ targetGroup: await service.getTargetGroup(context.req.valid('param').name) }),
    )
    .delete('/:name', validate('param', nameParam), async (context) => {
      await service.deleteTargetGroup(context.req.valid('param').name);
      return context.body(null, 204);
    })
    .get('/:name/targets', validate('param', nameParam), async (context) =>
      context.json({ targets: await service.listTargets(context.req.valid('param').name) }),
    )
    .post(
      '/:name/targets',
      validate('param', nameParam),
      validate('json', targetsSchema),
      async (context) => {
        await service.registerTargets(
          context.req.valid('param').name,
          context.req.valid('json').targets,
        );
        return context.body(null, 204);
      },
    )
    .post(
      '/:name/targets/deregister',
      validate('param', nameParam),
      validate('json', targetsSchema),
      async (context) => {
        await service.deregisterTargets(
          context.req.valid('param').name,
          context.req.valid('json').targets,
        );
        return context.body(null, 204);
      },
    )
    .patch(
      '/:name/health-check',
      validate('param', nameParam),
      validate('json', z.object({ healthCheck: z.object(healthCheckShape).partial() })),
      async (context) => {
        await service.changeHealthCheck(
          context.req.valid('param').name,
          context.req.valid('json').healthCheck,
        );
        return context.body(null, 204);
      },
    )
    .get('/:name/attributes', validate('param', nameParam), async (context) =>
      context.json({ attributes: await service.getAttributes(context.req.valid('param').name) }),
    )
    .put(
      '/:name/attributes',
      validate('param', nameParam),
      validate('json', attributesSchema),
      async (context) => {
        await service.setAttributes(
          context.req.valid('param').name,
          context.req.valid('json').attributes,
        );
        return context.body(null, 204);
      },
    )
    .get(
      '/:name/metrics',
      validate('param', nameParam),
      validate('query', metricsQuerySchema),
      async (context) =>
        context.json({
          metrics: await service.getMetrics(
            context.req.valid('param').name,
            toMetricWindow(context.req.valid('query')),
          ),
        }),
    )
    .get('/:name/tags', validate('param', nameParam), async (context) =>
      context.json({ tags: await service.getTags(context.req.valid('param').name) }),
    )
    .put(
      '/:name/tags',
      validate('param', nameParam),
      validate('json', tagsBodySchema),
      async (context) => {
        await service.setTags(context.req.valid('param').name, context.req.valid('json').tags);
        return context.body(null, 204);
      },
    );
}
