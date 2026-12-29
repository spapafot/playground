import type { WebACL } from '@aws-sdk/client-wafv2';
import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../../shared/metrics-query.js';
import { wafKeyParamSchema } from '../waf-common.js';
import type { WafContext } from '../waf-context.js';
import { readWebAcl } from '../web-acls/web-acl-store.js';
import { readSampledRequests } from './sampled-requests.js';
import { readTraffic } from './traffic-metrics.js';

/** The web ACL's own metric name, for its default action, and those of its rules. */
function listMetricNames({ VisibilityConfig: visibility, Rules: rules = [] }: WebACL): string[] {
  const names = [visibility, ...rules.map((rule) => rule.VisibilityConfig)].map(
    (config) => config?.MetricName ?? '',
  );
  return [...new Set(names.filter(Boolean))];
}

/** What WAF counted and sampled of the requests to a web ACL's resources. */
export function createTrafficRoutes({ waf, cloudwatch, region }: WafContext): Hono {
  return new Hono()
    .get(
      '/:scope/:name/:id/metrics',
      validate('param', wafKeyParamSchema),
      validate('query', metricsQuerySchema),
      async (context) => {
        const key = context.req.valid('param');
        const { state } = await readWebAcl(waf, key);
        const traffic = await readTraffic(
          cloudwatch(),
          { scope: key.scope, region, metricName: state.VisibilityConfig?.MetricName ?? key.name },
          toMetricWindow(context.req.valid('query')),
        );
        return context.json({ traffic });
      },
    )
    .get(
      '/:scope/:name/:id/sampled-requests',
      validate('param', wafKeyParamSchema),
      async (context) => {
        const { scope, ...key } = context.req.valid('param');
        const { state } = await readWebAcl(waf, { scope, ...key });
        const source = { scope, arn: state.ARN ?? '' };
        return context.json({
          sampledRequests: await readSampledRequests(waf, source, listMetricNames(state)),
        });
      },
    );
}
