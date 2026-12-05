import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { createLoadBalancersService } from './load-balancers-service.js';
import {
  attributesSchema,
  instanceIdsSchema,
  loadBalancerNameSchema,
  portSchema,
  securityGroupIdsSchema,
  subnetIdSchema,
  tagsBodySchema,
  tagsSchema,
} from './load-balancing-schemas.js';

// ELB limits: 50 listeners on an Application or Network Load Balancer, 100 on a Classic one,
// 5 path patterns per rule, rule priorities 1-50000
const MAX_LISTENERS = 50;
const MAX_CLASSIC_LISTENERS = 100;
const MAX_PATH_PATTERNS = 5;
const MAX_PATH_PATTERN_LENGTH = 128;
const MAX_RULE_PRIORITY = 50_000;
const MIN_HEALTH_CHECK_TIMEOUT = 2;
const MAX_HEALTH_CHECK_TIMEOUT = 60;
const MIN_HEALTH_CHECK_INTERVAL = 5;
const MAX_HEALTH_CHECK_INTERVAL = 300;
const MIN_THRESHOLD = 2;
const MAX_THRESHOLD = 10;
const MAX_DRAINING_TIMEOUT = 3600;
const MAX_IDLE_TIMEOUT = 4000;
/** HTTP:80/index.html, HTTPS:443/, TCP:80, SSL:443 */
const CLASSIC_PING_TARGET_PATTERN = /^(HTTPS?:\d{1,5}\/\S*|(TCP|SSL):\d{1,5})$/;
/** The hex ID at the end of a listener or rule ARN. */
const ARN_ID_PATTERN = /^[0-9a-f]+$/;

const nameParam = z.object({ name: loadBalancerNameSchema });
const listenerParam = nameParam.extend({
  listenerId: z.string().regex(ARN_ID_PATTERN, 'Expected a listener ID'),
});
const ruleParam = listenerParam.extend({
  ruleId: z.string().regex(ARN_ID_PATTERN, 'Expected a rule ID'),
});
const classicPortParam = nameParam.extend({ port: z.coerce.number().int().min(1).max(65535) });
const targetGroupArnSchema = z
  .string()
  .startsWith('arn:', 'Expected a target group ARN')
  .includes(':targetgroup/', { message: 'Expected a target group ARN' });

const listenerSchema = z.object({
  protocol: z.enum(['HTTP', 'TCP', 'UDP', 'TCP_UDP']).optional(),
  port: portSchema.optional(),
  targetGroupArn: targetGroupArnSchema,
});

const createLoadBalancerSchema = z.object({
  name: loadBalancerNameSchema,
  type: z.enum(['application', 'network', 'gateway']),
  scheme: z.enum(['internet-facing', 'internal']).optional(),
  ipAddressType: z.literal('ipv4').default('ipv4'),
  subnetIds: z.array(subnetIdSchema).min(1, 'Choose at least one subnet'),
  securityGroupIds: securityGroupIdsSchema.default([]),
  listeners: z.array(listenerSchema).max(MAX_LISTENERS).default([]),
  tags: tagsSchema.default([]),
});

const createRuleSchema = z.object({
  priority: z.number().int().min(1).max(MAX_RULE_PRIORITY),
  pathPatterns: z
    .array(z.string().min(1).max(MAX_PATH_PATTERN_LENGTH))
    .min(1)
    .max(MAX_PATH_PATTERNS),
  targetGroupArn: targetGroupArnSchema,
});

const securityGroupsBodySchema = z.object({
  securityGroupIds: securityGroupIdsSchema.min(1, 'Choose at least one security group'),
});

const classicProtocolSchema = z.enum(['HTTP', 'TCP']);
const classicListenerSchema = z.object({
  protocol: classicProtocolSchema,
  port: portSchema,
  instanceProtocol: classicProtocolSchema,
  instancePort: portSchema,
});

const classicHealthCheckSchema = z
  .object({
    target: z
      .string()
      .regex(CLASSIC_PING_TARGET_PATTERN, 'Expected a ping target such as HTTP:80/index.html'),
    interval: z.number().int().min(MIN_HEALTH_CHECK_INTERVAL).max(MAX_HEALTH_CHECK_INTERVAL),
    timeout: z.number().int().min(MIN_HEALTH_CHECK_TIMEOUT).max(MAX_HEALTH_CHECK_TIMEOUT),
    unhealthyThreshold: z.number().int().min(MIN_THRESHOLD).max(MAX_THRESHOLD),
    healthyThreshold: z.number().int().min(MIN_THRESHOLD).max(MAX_THRESHOLD),
  })
  .refine((healthCheck) => healthCheck.timeout < healthCheck.interval, {
    message: 'The timeout must be less than the interval',
    path: ['timeout'],
  });

const connectionDrainingSchema = z.object({
  enabled: z.boolean(),
  timeout: z.number().int().min(1).max(MAX_DRAINING_TIMEOUT),
});

const createClassicSchema = z.object({
  name: loadBalancerNameSchema,
  scheme: z.enum(['internet-facing', 'internal']),
  subnetIds: z.array(subnetIdSchema).min(1, 'Choose at least one subnet'),
  securityGroupIds: securityGroupIdsSchema.default([]),
  listeners: z.array(classicListenerSchema).min(1).max(MAX_CLASSIC_LISTENERS),
  healthCheck: classicHealthCheckSchema,
  instanceIds: instanceIdsSchema.default([]),
  attributes: z.object({
    crossZoneLoadBalancing: z.boolean(),
    connectionDraining: connectionDrainingSchema,
  }),
  tags: tagsSchema.default([]),
});

const classicAttributesSchema = z.object({
  crossZoneLoadBalancing: z.boolean(),
  connectionDraining: connectionDrainingSchema,
  idleTimeout: z.number().int().min(1).max(MAX_IDLE_TIMEOUT),
});

const instancesBodySchema = z.object({
  instanceIds: instanceIdsSchema.min(1, 'Choose at least one instance'),
});

/**
 * Load balancers: the merged list, the instance lookup, creates, and per load balancer the
 * Application/Network/Gateway routes under /elbv2/:name and the Classic ones under
 * /classic/:name. The fixed first segment keeps a load balancer named "classic" or "instances"
 * from matching another route.
 */
export function createLoadBalancersRoutes(clients: Ec2Context) {
  const service = createLoadBalancersService(clients);
  const classic = service.classic;
  return new Hono()
    .get('/', async (context) => context.json({ loadBalancers: await service.listLoadBalancers() }))
    .post('/', validate('json', createLoadBalancerSchema), async (context) =>
      context.json(
        { loadBalancer: await service.createLoadBalancer(context.req.valid('json')) },
        201,
      ),
    )
    .post('/classic', validate('json', createClassicSchema), async (context) =>
      context.json(
        { loadBalancer: await classic.createLoadBalancer(context.req.valid('json')) },
        201,
      ),
    )
    .get('/instances', async (context) =>
      context.json({ instances: await service.listInstanceOptions() }),
    )
    .get('/elbv2/:name', validate('param', nameParam), async (context) =>
      context.json({
        loadBalancer: await service.getLoadBalancer(context.req.valid('param').name),
      }),
    )
    .delete('/elbv2/:name', validate('param', nameParam), async (context) => {
      await service.deleteLoadBalancer(context.req.valid('param').name);
      return context.body(null, 204);
    })
    .get('/elbv2/:name/listeners', validate('param', nameParam), async (context) =>
      context.json({ listeners: await service.listListeners(context.req.valid('param').name) }),
    )
    .post(
      '/elbv2/:name/listeners',
      validate('param', nameParam),
      validate('json', listenerSchema),
      async (context) =>
        context.json(
          {
            listener: await service.addListener(
              context.req.valid('param').name,
              context.req.valid('json'),
            ),
          },
          201,
        ),
    )
    .delete(
      '/elbv2/:name/listeners/:listenerId',
      validate('param', listenerParam),
      async (context) => {
        const { name, listenerId } = context.req.valid('param');
        await service.deleteListener(name, listenerId);
        return context.body(null, 204);
      },
    )
    .get(
      '/elbv2/:name/listeners/:listenerId/rules',
      validate('param', listenerParam),
      async (context) => {
        const { name, listenerId } = context.req.valid('param');
        return context.json({ rules: await service.listRules(name, listenerId) });
      },
    )
    .post(
      '/elbv2/:name/listeners/:listenerId/rules',
      validate('param', listenerParam),
      validate('json', createRuleSchema),
      async (context) => {
        const { name, listenerId } = context.req.valid('param');
        const rule = await service.createRule(name, listenerId, context.req.valid('json'));
        return context.json({ rule }, 201);
      },
    )
    .delete(
      '/elbv2/:name/listeners/:listenerId/rules/:ruleId',
      validate('param', ruleParam),
      async (context) => {
        const { name, listenerId, ruleId } = context.req.valid('param');
        await service.deleteRule(name, listenerId, ruleId);
        return context.body(null, 204);
      },
    )
    .get('/elbv2/:name/attributes', validate('param', nameParam), async (context) =>
      context.json({ attributes: await service.getAttributes(context.req.valid('param').name) }),
    )
    .put(
      '/elbv2/:name/attributes',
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
    .put(
      '/elbv2/:name/security-groups',
      validate('param', nameParam),
      validate('json', securityGroupsBodySchema),
      async (context) => {
        await service.setSecurityGroups(
          context.req.valid('param').name,
          context.req.valid('json').securityGroupIds,
        );
        return context.body(null, 204);
      },
    )
    .get('/elbv2/:name/tags', validate('param', nameParam), async (context) =>
      context.json({ tags: await service.getTags(context.req.valid('param').name) }),
    )
    .put(
      '/elbv2/:name/tags',
      validate('param', nameParam),
      validate('json', tagsBodySchema),
      async (context) => {
        await service.setTags(context.req.valid('param').name, context.req.valid('json').tags);
        return context.body(null, 204);
      },
    )
    .get('/classic/:name', validate('param', nameParam), async (context) =>
      context.json({
        loadBalancer: await classic.getLoadBalancer(context.req.valid('param').name),
      }),
    )
    .delete('/classic/:name', validate('param', nameParam), async (context) => {
      await classic.deleteLoadBalancer(context.req.valid('param').name);
      return context.body(null, 204);
    })
    .post(
      '/classic/:name/listeners',
      validate('param', nameParam),
      validate('json', classicListenerSchema),
      async (context) => {
        const listener = context.req.valid('json');
        await classic.addListener(context.req.valid('param').name, listener);
        return context.json({ listener }, 201);
      },
    )
    .delete(
      '/classic/:name/listeners/:port',
      validate('param', classicPortParam),
      async (context) => {
        const { name, port } = context.req.valid('param');
        await classic.deleteListener(name, port);
        return context.body(null, 204);
      },
    )
    .put(
      '/classic/:name/health-check',
      validate('param', nameParam),
      validate('json', z.object({ healthCheck: classicHealthCheckSchema })),
      async (context) => {
        await classic.configureHealthCheck(
          context.req.valid('param').name,
          context.req.valid('json').healthCheck,
        );
        return context.body(null, 204);
      },
    )
    .get('/classic/:name/instance-health', validate('param', nameParam), async (context) =>
      context.json({
        instances: await classic.listInstanceHealth(context.req.valid('param').name),
      }),
    )
    .post(
      '/classic/:name/instances',
      validate('param', nameParam),
      validate('json', instancesBodySchema),
      async (context) => {
        await classic.registerInstances(
          context.req.valid('param').name,
          context.req.valid('json').instanceIds,
        );
        return context.body(null, 204);
      },
    )
    .post(
      '/classic/:name/instances/deregister',
      validate('param', nameParam),
      validate('json', instancesBodySchema),
      async (context) => {
        await classic.deregisterInstances(
          context.req.valid('param').name,
          context.req.valid('json').instanceIds,
        );
        return context.body(null, 204);
      },
    )
    .get('/classic/:name/attributes', validate('param', nameParam), async (context) =>
      context.json({ attributes: await classic.getAttributes(context.req.valid('param').name) }),
    )
    .put(
      '/classic/:name/attributes',
      validate('param', nameParam),
      validate('json', classicAttributesSchema),
      async (context) => {
        await classic.setAttributes(context.req.valid('param').name, context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .put(
      '/classic/:name/security-groups',
      validate('param', nameParam),
      validate('json', securityGroupsBodySchema),
      async (context) => {
        await classic.setSecurityGroups(
          context.req.valid('param').name,
          context.req.valid('json').securityGroupIds,
        );
        return context.body(null, 204);
      },
    )
    .get('/classic/:name/tags', validate('param', nameParam), async (context) =>
      context.json({ tags: await classic.getTags(context.req.valid('param').name) }),
    );
}
