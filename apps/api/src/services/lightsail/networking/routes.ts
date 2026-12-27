import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { LightsailContext } from '../lightsail-context.js';
import {
  deleteErrorResponse,
  saveErrorResponse,
  setPrivateOriginAccess,
} from './distribution-hosting-service.js';
import { updateDistributionBundle } from './distribution-plan-service.js';
import {
  saveWafRuleGroup,
  setWafEnabled,
  turnOffWafRuleGroups,
} from './distribution-waf-service.js';
import {
  attachDistributionCertificate,
  createDistribution,
  deleteDistribution,
  detachDistributionCertificate,
  getDistribution,
  getLatestCacheReset,
  listDistributions,
  resetDistributionCache,
  updateDistribution,
} from './distributions-service.js';
import { setIpAddressType } from './ip-address-types-service.js';
import {
  attachInstances,
  attachTlsCertificate,
  createLoadBalancer,
  createTlsCertificate,
  deleteLoadBalancer,
  deleteTlsCertificate,
  detachInstances,
  getLoadBalancer,
  listLoadBalancers,
  listTlsCertificates,
  listTlsPolicies,
  updateLoadBalancerAttributes,
} from './load-balancers-service.js';
import {
  attachDistributionCertificateSchema,
  createDistributionSchema,
  createLoadBalancerSchema,
  createTlsCertificateSchema,
  deleteCertificateQuerySchema,
  distributionBundleSchema,
  errorCodeParamSchema,
  instanceNamesSchema,
  ipAddressTypeSchema,
  loadBalancerAttributesSchema,
  privateOriginAccessSchema,
  saveErrorResponseSchema,
  saveWafRuleGroupSchema,
  turnOffRuleGroupsSchema,
  updateDistributionSchema,
  wafEnabledSchema,
} from './networking-schemas.js';

function loadBalancerRoutes(context: LightsailContext): Hono {
  return new Hono()
    .get('/load-balancers', async (c) =>
      c.json({ loadBalancers: await listLoadBalancers(context) }),
    )
    .post('/load-balancers', validate('json', createLoadBalancerSchema), async (c) =>
      c.json({ loadBalancer: await createLoadBalancer(context, c.req.valid('json')) }, 201),
    )
    .get('/load-balancer-tls-policies', async (c) =>
      c.json({ tlsPolicies: await listTlsPolicies(context) }),
    )
    .get('/load-balancers/:name', async (c) =>
      c.json({ loadBalancer: await getLoadBalancer(context, c.req.param('name')) }),
    )
    .delete('/load-balancers/:name', async (c) => {
      await deleteLoadBalancer(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .post('/load-balancers/:name/instances', validate('json', instanceNamesSchema), async (c) => {
      await attachInstances(context, c.req.param('name'), c.req.valid('json').instanceNames);
      return c.body(null, 204);
    })
    .delete('/load-balancers/:name/instances/:instanceName', async (c) => {
      await detachInstances(context, c.req.param('name'), [c.req.param('instanceName')]);
      return c.body(null, 204);
    })
    .put(
      '/load-balancers/:name/ip-address-type',
      validate('json', ipAddressTypeSchema),
      async (c) => {
        await setIpAddressType(context, 'LoadBalancer', c.req.param('name'), c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .patch(
      '/load-balancers/:name/attributes',
      validate('json', loadBalancerAttributesSchema),
      async (c) => {
        await updateLoadBalancerAttributes(context, c.req.param('name'), c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .get('/load-balancers/:name/certificates', async (c) =>
      c.json({ certificates: await listTlsCertificates(context, c.req.param('name')) }),
    )
    .post(
      '/load-balancers/:name/certificates',
      validate('json', createTlsCertificateSchema),
      async (c) => {
        const certificate = await createTlsCertificate(
          context,
          c.req.param('name'),
          c.req.valid('json'),
        );
        return c.json({ certificate }, 201);
      },
    )
    .post('/load-balancers/:name/certificates/:certificateName/attach', async (c) => {
      await attachTlsCertificate(context, c.req.param('name'), c.req.param('certificateName'));
      return c.body(null, 204);
    })
    .delete(
      '/load-balancers/:name/certificates/:certificateName',
      validate('query', deleteCertificateQuerySchema),
      async (c) => {
        await deleteTlsCertificate(
          context,
          c.req.param('name'),
          c.req.param('certificateName'),
          c.req.valid('query').force,
        );
        return c.body(null, 204);
      },
    );
}

function distributionRoutes(context: LightsailContext): Hono {
  return new Hono()
    .get('/distributions', async (c) => c.json({ distributions: await listDistributions(context) }))
    .post('/distributions', validate('json', createDistributionSchema), async (c) =>
      c.json({ distribution: await createDistribution(context, c.req.valid('json')) }, 201),
    )
    .get('/distributions/:name', async (c) =>
      c.json({ distribution: await getDistribution(context, c.req.param('name')) }),
    )
    .patch('/distributions/:name', validate('json', updateDistributionSchema), async (c) => {
      await updateDistribution(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    })
    .delete('/distributions/:name', async (c) => {
      await deleteDistribution(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .put('/distributions/:name/bundle', validate('json', distributionBundleSchema), async (c) => {
      await updateDistributionBundle(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    })
    .put(
      '/distributions/:name/ip-address-type',
      validate('json', ipAddressTypeSchema),
      async (c) => {
        await setIpAddressType(context, 'Distribution', c.req.param('name'), c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .put(
      '/distributions/:name/private-origin-access',
      validate('json', privateOriginAccessSchema),
      async (c) => {
        await setPrivateOriginAccess(context, c.req.param('name'), c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .put(
      '/distributions/:name/error-responses/:errorCode',
      validate('param', errorCodeParamSchema),
      validate('json', saveErrorResponseSchema),
      async (c) => {
        const { errorCode } = c.req.valid('param');
        await saveErrorResponse(context, c.req.param('name'), errorCode, c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .delete(
      '/distributions/:name/error-responses/:errorCode',
      validate('param', errorCodeParamSchema),
      async (c) => {
        await deleteErrorResponse(context, c.req.param('name'), c.req.valid('param').errorCode);
        return c.body(null, 204);
      },
    )
    .put('/distributions/:name/waf', validate('json', wafEnabledSchema), async (c) => {
      await setWafEnabled(context, c.req.param('name'), c.req.valid('json').isEnabled);
      return c.body(null, 204);
    })
    .put(
      '/distributions/:name/waf/rule-groups/:ruleGroup',
      validate('json', saveWafRuleGroupSchema),
      async (c) => {
        const { name, ruleGroup } = c.req.param();
        await saveWafRuleGroup(context, name, ruleGroup, c.req.valid('json'));
        return c.body(null, 204);
      },
    )
    .delete('/distributions/:name/waf/rule-groups/:ruleGroup', async (c) => {
      await turnOffWafRuleGroups(context, c.req.param('name'), [c.req.param('ruleGroup')]);
      return c.body(null, 204);
    })
    .post(
      '/distributions/:name/waf/rule-groups/turn-off',
      validate('json', turnOffRuleGroupsSchema),
      async (c) => {
        const { ruleGroups } = c.req.valid('json');
        await turnOffWafRuleGroups(context, c.req.param('name'), ruleGroups);
        return c.body(null, 204);
      },
    )
    .post('/distributions/:name/cache-reset', async (c) =>
      c.json({ cacheReset: await resetDistributionCache(context, c.req.param('name')) }, 201),
    )
    .get('/distributions/:name/cache-reset', async (c) =>
      c.json({ cacheReset: await getLatestCacheReset(context, c.req.param('name')) }),
    )
    .post(
      '/distributions/:name/certificate',
      validate('json', attachDistributionCertificateSchema),
      async (c) => {
        await attachDistributionCertificate(
          context,
          c.req.param('name'),
          c.req.valid('json').certificateName,
        );
        return c.body(null, 204);
      },
    )
    .delete('/distributions/:name/certificate', async (c) => {
      await detachDistributionCertificate(context, c.req.param('name'));
      return c.body(null, 204);
    });
}

/**
 * Load balancers with their TLS certificates, and distributions. Static IPs are the instances
 * area's routes; the Networking page builds on them. Metrics are left out: the emulator answers
 * no data (docs/screens/lightsail-networking.md).
 */
export function createNetworkingRoutes(context: LightsailContext): Hono {
  return new Hono().route('/', loadBalancerRoutes(context)).route('/', distributionRoutes(context));
}
