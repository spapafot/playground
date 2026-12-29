import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { WafJson } from '../rule-json.js';
import { wafKeyParamSchema } from '../waf-common.js';
import type { WafContext } from '../waf-context.js';
import { createLoggingService } from './logging-service.js';

/** WAF checks the fields and filters itself, with messages that name what is wrong. */
const wafJsonSchema = z.looseObject({}).transform((json): WafJson => json);

const loggingSchema = z.strictObject({
  destinationArn: z.string().min(1),
  redactedFields: z.array(wafJsonSchema),
  filter: wafJsonSchema.nullable(),
});

const loggingEditSchema = z.object({
  settings: loggingSchema.partial(),
  loaded: loggingSchema.nullable(),
});

/** The logging of a web ACL. */
export function createLoggingRoutes({ waf }: WafContext): Hono {
  const logging = createLoggingService(waf);
  return new Hono()
    .get('/:scope/:name/:id/logging', validate('param', wafKeyParamSchema), async (context) =>
      context.json({ logging: await logging.getLogging(context.req.valid('param')) }),
    )
    .put(
      '/:scope/:name/:id/logging',
      validate('param', wafKeyParamSchema),
      validate('json', loggingEditSchema),
      async (context) => {
        await logging.saveLogging(context.req.valid('param'), context.req.valid('json'));
        return context.body(null, 204);
      },
    )
    .delete('/:scope/:name/:id/logging', validate('param', wafKeyParamSchema), async (context) => {
      await logging.disableLogging(context.req.valid('param'));
      return context.body(null, 204);
    });
}
