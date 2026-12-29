import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import {
  certificateSourceShape,
  hasOneCertificate,
  listenerCertificateSchema,
  listenerSchema,
} from './listener-schemas.js';
import { createListenersRoutes } from './listeners-routes.js';
import { createLoadBalancerSettingsRoutes } from './load-balancer-settings-routes.js';
import { createLoadBalancersService } from './load-balancers-service.js';
import {
  attributesSchema,
  instanceIdsSchema,
  ipAddressTypeSchema,
  loadBalancerNameSchema,
  portSchema,
  securityGroupChangesSchema,
  securityGroupIdsSchema,
  subnetChangesSchema,
  subnetIdsSchema,
  tagsBodySchema,
  tagsSchema,
  webAclArnSchema,
} from './load-balancing-schemas.js';

// ELB limits: 50 listeners on an Application or Network Load Balancer, 100 on a Classic one
const MAX_LISTENERS = 50;
const MAX_CLASSIC_LISTENERS = 100;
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
const nameParam = z.object({ name: loadBalancerNameSchema });
const classicPortParam = nameParam.extend({ port: z.coerce.number().int().min(1).max(65535) });
const sslPoliciesQuery = z.object({ type: z.enum(['application', 'network']) });

const createLoadBalancerSchema = z
  .object({
    name: loadBalancerNameSchema,
    type: z.enum(['application', 'network', 'gateway']),
    scheme: z.enum(['internet-facing', 'internal']).optional(),
    ipAddressType: ipAddressTypeSchema.default('ipv4'),
    subnetIds: subnetIdsSchema,
    securityGroupIds: securityGroupIdsSchema.default([]),
    listeners: z.array(listenerSchema).max(MAX_LISTENERS).default([]),
    webAclArn: webAclArnSchema.optional(),
    tags: tagsSchema.default([]),
  })
  .refine((input) => input.type === 'application' || input.webAclArn === undefined, {
    message: 'Only an Application Load Balancer can have a web ACL',
    path: ['webAclArn'],
  });

const classicProtocolSchema = z.enum(['HTTP', 'HTTPS', 'TCP', 'SSL']);
const CLASSIC_SECURE_PROTOCOLS = ['HTTPS', 'SSL'];
const CLASSIC_HTTP_PROTOCOLS = ['HTTP', 'HTTPS'];

const classicListenerSchema = z
  .object({
    protocol: classicProtocolSchema,
    port: portSchema,
    instanceProtocol: classicProtocolSchema,
    instancePort: portSchema,
    ...certificateSourceShape,
  })
  .refine(
    (listener) =>
      CLASSIC_HTTP_PROTOCOLS.includes(listener.protocol) ===
      CLASSIC_HTTP_PROTOCOLS.includes(listener.instanceProtocol),
    {
      message: 'HTTP and HTTPS go to HTTP or HTTPS instances, TCP and SSL to TCP or SSL ones',
      path: ['instanceProtocol'],
    },
  )
  .refine(
    (listener) =>
      CLASSIC_SECURE_PROTOCOLS.includes(listener.protocol)
        ? hasOneCertificate(listener)
        : !listener.certificateArn && !listener.importedCertificate,
    {
      message: 'An HTTPS or SSL listener needs one certificate, the others take none',
      path: ['certificateArn'],
    },
  );

const classicHealthCheckShape = {
  target: z
    .string()
    .regex(CLASSIC_PING_TARGET_PATTERN, 'Expected a ping target such as HTTP:80/index.html'),
  interval: z.number().int().min(MIN_HEALTH_CHECK_INTERVAL).max(MAX_HEALTH_CHECK_INTERVAL),
  timeout: z.number().int().min(MIN_HEALTH_CHECK_TIMEOUT).max(MAX_HEALTH_CHECK_TIMEOUT),
  unhealthyThreshold: z.number().int().min(MIN_THRESHOLD).max(MAX_THRESHOLD),
  healthyThreshold: z.number().int().min(MIN_THRESHOLD).max(MAX_THRESHOLD),
};
const classicHealthCheckSchema = z
  .object(classicHealthCheckShape)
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
  subnetIds: subnetIdsSchema,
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
    .route('/', createListenersRoutes(service.listeners))
    .route('/', createLoadBalancerSettingsRoutes(service))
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
    .get('/ssl-policies', validate('query', sslPoliciesQuery), async (context) =>
      context.json({
        sslPolicies: await service.listeners.listSslPolicies(context.req.valid('query').type),
      }),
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
    .get('/elbv2/:name/url', validate('param', nameParam), async (context) =>
      context.json({ url: await service.listeners.getUrl(context.req.valid('param').name) }),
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
    .patch(
      '/elbv2/:name/security-groups',
      validate('param', nameParam),
      validate('json', securityGroupChangesSchema),
      async (context) => {
        const { addedGroupIds, removedGroupIds } = context.req.valid('json');
        await service.changeSecurityGroups(
          context.req.valid('param').name,
          addedGroupIds,
          removedGroupIds,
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
        await classic.addListener(context.req.valid('param').name, context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .put(
      '/classic/:name/listeners/:port/certificate',
      validate('param', classicPortParam),
      validate('json', listenerCertificateSchema),
      async (context) => {
        const { name, port } = context.req.valid('param');
        await classic.changeListenerCertificate(name, port, context.req.valid('json'));
        return context.body(null, 204);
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
    .patch(
      '/classic/:name/health-check',
      validate('param', nameParam),
      validate('json', z.object({ healthCheck: z.object(classicHealthCheckShape).partial() })),
      async (context) => {
        await classic.changeHealthCheck(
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
    .patch(
      '/classic/:name/attributes',
      validate('param', nameParam),
      validate('json', classicAttributesSchema.partial()),
      async (context) => {
        await classic.setAttributes(context.req.valid('param').name, context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .patch(
      '/classic/:name/security-groups',
      validate('param', nameParam),
      validate('json', securityGroupChangesSchema),
      async (context) => {
        const { addedGroupIds, removedGroupIds } = context.req.valid('json');
        await classic.changeSecurityGroups(
          context.req.valid('param').name,
          addedGroupIds,
          removedGroupIds,
        );
        return context.body(null, 204);
      },
    )
    .patch(
      '/classic/:name/subnets',
      validate('param', nameParam),
      validate('json', subnetChangesSchema),
      async (context) => {
        const { addedSubnetIds, removedSubnetIds } = context.req.valid('json');
        await classic.changeSubnets(
          context.req.valid('param').name,
          addedSubnetIds,
          removedSubnetIds,
        );
        return context.body(null, 204);
      },
    )
    .get('/classic/:name/tags', validate('param', nameParam), async (context) =>
      context.json({ tags: await classic.getTags(context.req.valid('param').name) }),
    );
}
