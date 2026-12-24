import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { REST_METHODS } from '../common-schemas.js';
import type { RestCorsService } from './rest-cors-service.js';

/** A header value becomes a quoted literal in the mapping, so it cannot hold a quote. */
const LITERAL_PATTERN = /^[^']*$/;
const MAX_AGE_SECONDS = 86400;
const LITERAL_MESSAGE = 'Values cannot contain single quotes';

export const REST_CORS_PATH = '/rest-apis/:apiId/resources/:resourceId/cors';

/** As the GET route answers it. */
const loadedCorsSchema = z.object({
  methods: z.array(z.string()),
  allowHeaders: z.string(),
  allowOrigin: z.string(),
  exposeHeaders: z.string(),
  maxAge: z.number().nullable(),
  allowCredentials: z.boolean(),
});

export const enableCorsSchema = z.object({
  gatewayResponses: z.array(z.enum(['DEFAULT_4XX', 'DEFAULT_5XX'])),
  methods: z.array(z.enum(REST_METHODS)),
  allowHeaders: z
    .string()
    .trim()
    .min(1, 'Enter the allowed headers')
    .regex(LITERAL_PATTERN, LITERAL_MESSAGE),
  allowOrigin: z
    .string()
    .trim()
    .min(1, 'Enter the allowed origin')
    .regex(LITERAL_PATTERN, LITERAL_MESSAGE),
  exposeHeaders: z.string().trim().regex(LITERAL_PATTERN, LITERAL_MESSAGE),
  maxAge: z.number().int().min(0).max(MAX_AGE_SECONDS).nullable(),
  allowCredentials: z.boolean(),
  loaded: loadedCorsSchema.nullable().optional(),
});

/** Enable CORS on one REST resource. */
export function createRestCorsRoutes(service: RestCorsService) {
  return new Hono()
    .get('/', async (context) =>
      context.json({
        cors: await service.getCors(
          context.req.param('apiId') ?? '',
          context.req.param('resourceId') ?? '',
        ),
      }),
    )
    .post('/', validate('json', enableCorsSchema), async (context) => {
      const cors = await service.enableCors(
        context.req.param('apiId') ?? '',
        context.req.param('resourceId') ?? '',
        context.req.valid('json'),
      );
      return context.json({ cors });
    });
}
