import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { ruleSchema } from '../rule-json.js';
import { addressesSchema, addressVersionSchema } from '../sets/set-schemas.js';
import { nameSchema, wafKeyParamSchema } from '../waf-common.js';
import type { RulesService } from './rules-service.js';

const responseBodySchema = z.object({
  ContentType: z.enum(['TEXT_PLAIN', 'TEXT_HTML', 'APPLICATION_JSON']),
  Content: z.string().min(1, 'Enter the response body'),
});

const addRuleSchema = z.object({
  rule: ruleSchema,
  newIpSet: z
    .object({
      name: nameSchema,
      addressVersion: addressVersionSchema,
      addresses: addressesSchema,
    })
    .optional(),
});

const ruleNameParamSchema = wafKeyParamSchema.extend({ ruleName: z.string().min(1) });
const bodyNameParamSchema = wafKeyParamSchema.extend({ bodyName: nameSchema });

/** The routes of the rules and response bodies of one web ACL or rule group. */
export function createRuleRoutes(service: RulesService): Hono {
  return new Hono()
    .post(
      '/:scope/:name/:id/rules',
      validate('param', wafKeyParamSchema),
      validate('json', addRuleSchema),
      async (context) => {
        await service.addRule(context.req.valid('param'), context.req.valid('json'));
        return context.body(null, 201);
      },
    )
    .put(
      '/:scope/:name/:id/rules',
      validate('param', wafKeyParamSchema),
      // A stored rule can be one that the schema refuses, so only the new one is checked
      validate('json', z.object({ rule: ruleSchema, loaded: z.looseObject({ Name: z.string() }) })),
      async (context) => {
        const { rule, loaded } = context.req.valid('json');
        await service.replaceRule(context.req.valid('param'), {
          rule,
          loaded: { Statement: {}, ...loaded },
        });
        return context.body(null, 204);
      },
    )
    .delete(
      '/:scope/:name/:id/rules/:ruleName',
      validate('param', ruleNameParamSchema),
      async (context) => {
        const { ruleName, ...key } = context.req.valid('param');
        await service.deleteRule(key, ruleName);
        return context.body(null, 204);
      },
    )
    .put(
      '/:scope/:name/:id/rule-order',
      validate('param', wafKeyParamSchema),
      validate('json', z.object({ names: z.array(z.string()), loaded: z.array(z.string()) })),
      async (context) => {
        await service.reorderRules(context.req.valid('param'), context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .get(
      '/:scope/:name/:id/rule-capacities',
      validate('param', wafKeyParamSchema),
      async (context) =>
        context.json({ capacities: await service.listCapacities(context.req.valid('param')) }),
    )
    .put(
      '/:scope/:name/:id/response-bodies/:bodyName',
      validate('param', bodyNameParamSchema),
      validate(
        'json',
        z.object({ body: responseBodySchema, loaded: responseBodySchema.nullable() }),
      ),
      async (context) => {
        const { bodyName, ...key } = context.req.valid('param');
        await service.putResponseBody(key, bodyName, context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .delete(
      '/:scope/:name/:id/response-bodies/:bodyName',
      validate('param', bodyNameParamSchema),
      async (context) => {
        const { bodyName, ...key } = context.req.valid('param');
        await service.deleteResponseBody(key, bodyName);
        return context.body(null, 204);
      },
    );
}
