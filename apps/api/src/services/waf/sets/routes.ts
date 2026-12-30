import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import { wafKeyParamSchema } from '../waf-common.js';
import type { IpSetsService } from './ip-sets.js';
import type { RegexPatternSetsService } from './regex-pattern-sets.js';
import {
  createIpSetSchema,
  createRegexPatternSetSchema,
  updateIpSetSchema,
  updateRegexPatternSetSchema,
} from './set-schemas.js';

export function createIpSetRoutes(service: IpSetsService): Hono {
  return new Hono()
    .get('/', async (context) => context.json({ ipSets: await service.listIpSets() }))
    .post('/', validate('json', createIpSetSchema), async (context) =>
      context.json({ ipSet: await service.createIpSet(context.req.valid('json')) }, 201),
    )
    .get('/:scope/:name/:id', validate('param', wafKeyParamSchema), async (context) =>
      context.json({ ipSet: await service.getIpSet(context.req.valid('param')) }),
    )
    .patch(
      '/:scope/:name/:id',
      validate('param', wafKeyParamSchema),
      validate('json', updateIpSetSchema),
      async (context) => {
        await service.updateIpSet(context.req.valid('param'), context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .delete('/:scope/:name/:id', validate('param', wafKeyParamSchema), async (context) => {
      await service.deleteIpSet(context.req.valid('param'));
      return context.body(null, 204);
    });
}

export function createRegexPatternSetRoutes(service: RegexPatternSetsService): Hono {
  return new Hono()
    .get('/', async (context) =>
      context.json({ regexPatternSets: await service.listRegexPatternSets() }),
    )
    .post('/', validate('json', createRegexPatternSetSchema), async (context) =>
      context.json(
        { regexPatternSet: await service.createRegexPatternSet(context.req.valid('json')) },
        201,
      ),
    )
    .get('/:scope/:name/:id', validate('param', wafKeyParamSchema), async (context) =>
      context.json({
        regexPatternSet: await service.getRegexPatternSet(context.req.valid('param')),
      }),
    )
    .patch(
      '/:scope/:name/:id',
      validate('param', wafKeyParamSchema),
      validate('json', updateRegexPatternSetSchema),
      async (context) => {
        await service.updateRegexPatternSet(context.req.valid('param'), context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .delete('/:scope/:name/:id', validate('param', wafKeyParamSchema), async (context) => {
      await service.deleteRegexPatternSet(context.req.valid('param'));
      return context.body(null, 204);
    });
}
