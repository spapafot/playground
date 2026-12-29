import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { ruleSchema } from '../rule-json.js';
import {
  descriptionSchema,
  metricNameSchema,
  nameSchema,
  scopeSchema,
  wafKeyParamSchema,
} from '../waf-common.js';
import type { RuleGroupsService } from './rule-groups-service.js';

const MAX_CAPACITY = 5000;

const createSchema = z.object({
  name: nameSchema,
  scope: scopeSchema,
  description: descriptionSchema,
  capacity: z.number().int().min(1).max(MAX_CAPACITY),
  metricName: metricNameSchema,
  rules: z.array(ruleSchema),
});

const updateSchema = z.object({
  description: descriptionSchema,
  // The stored name comes back with every change, whatever WAF took when it was made
  metricName: z.string().min(1).max(255),
  loaded: z.object({ description: z.string().nullable(), metricName: z.string() }),
});

export function createRuleGroupRoutes(service: RuleGroupsService): Hono {
  return new Hono()
    .get('/', async (context) => context.json({ ruleGroups: await service.listRuleGroups() }))
    .post('/', validate('json', createSchema), async (context) =>
      context.json({ ruleGroup: await service.createRuleGroup(context.req.valid('json')) }, 201),
    )
    .get('/:scope/:name/:id', validate('param', wafKeyParamSchema), async (context) =>
      context.json({ ruleGroup: await service.getRuleGroup(context.req.valid('param')) }),
    )
    .patch(
      '/:scope/:name/:id',
      validate('param', wafKeyParamSchema),
      validate('json', updateSchema),
      async (context) => {
        await service.changeSettings(context.req.valid('param'), context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .delete('/:scope/:name/:id', validate('param', wafKeyParamSchema), async (context) => {
      await service.deleteRuleGroup(context.req.valid('param'));
      return context.body(null, 204);
    });
}
