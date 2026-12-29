import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import { listFirehoseDestinations } from './logging/firehose-destinations.js';
import { createLoggingRoutes } from './logging/routes.js';
import { createResourcesService } from './resources/resources-service.js';
import { createRuleGroupRoutes } from './rule-groups/routes.js';
import { createRuleGroupsService } from './rule-groups/rule-groups-service.js';
import { ruleSchema } from './rule-json.js';
import { createManagedRuleGroupsService } from './rules/managed-rule-groups.js';
import { createRuleRoutes } from './rules/rule-routes.js';
import { checkCapacity, createRulesService } from './rules/rules-service.js';
import { createIpSetsService } from './sets/ip-sets.js';
import { createRegexPatternSetsService } from './sets/regex-pattern-sets.js';
import { createIpSetRoutes, createRegexPatternSetRoutes } from './sets/routes.js';
import { createTrafficRoutes } from './traffic/routes.js';
import { scopeSchema } from './waf-common.js';
import type { WafContext } from './waf-context.js';
import { createWebAclRoutes } from './web-acls/routes.js';
import { createWebAclService } from './web-acls/web-acl-service.js';
import { readWebAcl, saveWebAcl } from './web-acls/web-acl-store.js';

const scopeQuerySchema = z.object({ scope: scopeSchema });
const managedGroupParamSchema = z.object({
  vendorName: z.string().min(1),
  name: z.string().min(1),
});
const managedGroupQuerySchema = scopeQuerySchema.extend({ version: z.string().optional() });

export function createWafRoutes(context: WafContext) {
  const webAcls = createWebAclService(context);
  const resources = createResourcesService(context);
  const ruleGroups = createRuleGroupsService(context.waf);
  const ipSets = createIpSetsService(context.waf);
  const managedRuleGroups = createManagedRuleGroupsService(context.waf);
  const webAclRules = createRulesService(
    context.waf,
    {
      read: async (key) => (await readWebAcl(context.waf, key)).state,
      save: (key, change) => saveWebAcl(context.waf, key, change),
    },
    ipSets,
  );
  const ruleGroupRules = createRulesService(
    context.waf,
    {
      read: async (key) => (await ruleGroups.readRuleGroup(key)).state,
      save: ruleGroups.saveRuleGroup,
    },
    ipSets,
  );

  const routes = new Hono()
    .route('/web-acls', createWebAclRoutes(webAcls, resources))
    .route('/web-acls', createRuleRoutes(webAclRules))
    .route('/web-acls', createTrafficRoutes(context))
    .route('/web-acls', createLoggingRoutes(context))
    .route('/rule-groups', createRuleGroupRoutes(ruleGroups))
    .route('/rule-groups', createRuleRoutes(ruleGroupRules))
    .route('/ip-sets', createIpSetRoutes(ipSets))
    .route(
      '/regex-pattern-sets',
      createRegexPatternSetRoutes(createRegexPatternSetsService(context.waf)),
    )
    .get('/resources', validate('query', scopeQuerySchema), async (hono) =>
      hono.json({ resources: await resources.listCandidates(hono.req.valid('query').scope) }),
    )
    .get('/firehose-destinations', async (hono) =>
      hono.json({ firehoseDestinations: await listFirehoseDestinations(context.firehose()) }),
    )
    .post(
      '/capacity',
      validate('json', z.object({ scope: scopeSchema, rules: z.array(ruleSchema).min(1) })),
      async (hono) => {
        const { scope, rules } = hono.req.valid('json');
        return hono.json({ capacity: await checkCapacity(context.waf, scope, rules) });
      },
    )
    .get('/managed-rule-groups', validate('query', scopeQuerySchema), async (hono) => {
      const { scope } = hono.req.valid('query');
      return hono.json({
        managedRuleGroups: await managedRuleGroups.listManagedRuleGroups(scope),
      });
    })
    .get(
      '/managed-rule-groups/:vendorName/:name',
      validate('param', managedGroupParamSchema),
      validate('query', managedGroupQuerySchema),
      async (hono) =>
        hono.json({
          managedRuleGroup: await managedRuleGroups.getManagedRuleGroup({
            ...hono.req.valid('param'),
            ...hono.req.valid('query'),
          }),
        }),
    );
  return { routes, countWebAcls: webAcls.countWebAcls };
}
