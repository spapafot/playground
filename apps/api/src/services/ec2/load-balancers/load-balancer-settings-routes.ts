import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import type { LoadBalancersService } from './load-balancers-service.js';
import {
  ipAddressTypeSchema,
  loadBalancerNameSchema,
  subnetChangesSchema,
  webAclArnSchema,
} from './load-balancing-schemas.js';

const nameParam = z.object({ name: loadBalancerNameSchema });
const ipAddressTypeBody = z.object({ ipAddressType: ipAddressTypeSchema });
/** null takes the web ACL off. */
const webAclBody = z.object({ webAclArn: webAclArnSchema.nullable() });

/**
 * The network settings, integrations, metrics and resource map of an Application, Network or
 * Gateway Load Balancer. Mounted next to its other routes.
 */
export function createLoadBalancerSettingsRoutes(service: LoadBalancersService) {
  const LOAD_BALANCER = '/elbv2/:name';
  return new Hono()
    .patch(
      `${LOAD_BALANCER}/subnets`,
      validate('param', nameParam),
      validate('json', subnetChangesSchema),
      async (context) => {
        const { addedSubnetIds, removedSubnetIds } = context.req.valid('json');
        await service.changeSubnets(
          context.req.valid('param').name,
          addedSubnetIds,
          removedSubnetIds,
        );
        return context.body(null, 204);
      },
    )
    .put(
      `${LOAD_BALANCER}/ip-address-type`,
      validate('param', nameParam),
      validate('json', ipAddressTypeBody),
      async (context) => {
        await service.setIpAddressType(
          context.req.valid('param').name,
          context.req.valid('json').ipAddressType,
        );
        return context.body(null, 204);
      },
    )
    .get('/web-acls', async (context) => context.json({ webAcls: await service.listWebAcls() }))
    .get(`${LOAD_BALANCER}/web-acl`, validate('param', nameParam), async (context) =>
      context.json({ webAcl: await service.getWebAcl(context.req.valid('param').name) }),
    )
    .put(
      `${LOAD_BALANCER}/web-acl`,
      validate('param', nameParam),
      validate('json', webAclBody),
      async (context) => {
        await service.setWebAcl(
          context.req.valid('param').name,
          context.req.valid('json').webAclArn,
        );
        return context.body(null, 204);
      },
    )
    .get(
      `${LOAD_BALANCER}/metrics`,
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
    .get(`${LOAD_BALANCER}/resource-map`, validate('param', nameParam), async (context) =>
      context.json({
        resourceMap: await service.getResourceMap(context.req.valid('param').name),
      }),
    );
}
