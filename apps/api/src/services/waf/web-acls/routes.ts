import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { ruleSchema } from '../rule-json.js';
import type { ResourcesService } from '../resources/resources-service.js';
import {
  descriptionSchema,
  metricNameSchema,
  nameSchema,
  scopeSchema,
  wafKeyParamSchema,
} from '../waf-common.js';
import type { WebAclService } from './web-acl-service.js';
import {
  defaultActionSchema,
  loadedSettingsSchema,
  webAclSettingsSchema,
} from './web-acl-settings.js';

const resourceChoiceSchema = z.object({
  arn: z.string().min(1),
  webAclArn: z.string().min(1).nullable(),
});

const createSchema = z.object({
  name: nameSchema,
  scope: scopeSchema,
  description: descriptionSchema,
  defaultAction: defaultActionSchema,
  cloudWatchMetrics: z.boolean(),
  sampledRequests: z.boolean(),
  metricName: metricNameSchema,
  rules: z.array(ruleSchema),
  resources: z.array(resourceChoiceSchema),
});

export function createWebAclRoutes(webAcls: WebAclService, resources: ResourcesService): Hono {
  return new Hono()
    .get('/', async (context) => context.json({ webAcls: await webAcls.listWebAcls() }))
    .get('/options', validate('query', z.object({ scope: scopeSchema })), async (context) =>
      context.json({ webAcls: await webAcls.listOptions(context.req.valid('query').scope) }),
    )
    .post('/', validate('json', createSchema), async (context) =>
      context.json({ webAcl: await webAcls.createWebAcl(context.req.valid('json')) }, 201),
    )
    .get('/:scope/:name/:id', validate('param', wafKeyParamSchema), async (context) =>
      context.json({ webAcl: await webAcls.getWebAcl(context.req.valid('param')) }),
    )
    .patch(
      '/:scope/:name/:id',
      validate('param', wafKeyParamSchema),
      validate('json', z.object({ settings: webAclSettingsSchema, loaded: loadedSettingsSchema })),
      async (context) => {
        await webAcls.changeSettings(context.req.valid('param'), context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .delete('/:scope/:name/:id', validate('param', wafKeyParamSchema), async (context) => {
      await webAcls.deleteWebAcl(context.req.valid('param'));
      return context.body(null, 204);
    })
    .get('/:scope/:name/:id/resources', validate('param', wafKeyParamSchema), async (context) => {
      const key = context.req.valid('param');
      const { arn } = await webAcls.getWebAcl(key);
      return context.json({ resources: await resources.listProtected(arn, key.scope) });
    })
    .post(
      '/:scope/:name/:id/resources',
      validate('param', wafKeyParamSchema),
      validate('json', z.object({ resources: z.array(resourceChoiceSchema).min(1) })),
      async (context) => {
        const { arn } = await webAcls.getWebAcl(context.req.valid('param'));
        await resources.associate(arn, context.req.valid('json').resources);
        return context.body(null, 204);
      },
    )
    .delete(
      '/:scope/:name/:id/resources',
      validate('param', wafKeyParamSchema),
      validate('query', z.object({ arn: z.string().min(1) })),
      async (context) => {
        const { arn } = await webAcls.getWebAcl(context.req.valid('param'));
        await resources.disassociate(arn, context.req.valid('query').arn);
        return context.body(null, 204);
      },
    );
}
