import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { ApiImportService } from './api-import-service.js';

// The same limit the reimport of an HTTP API uses
const MAX_DEFINITION_LENGTH = 5 * 1024 * 1024;

function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

const definition = z
  .string()
  .trim()
  .min(1, 'Enter an OpenAPI definition')
  .max(MAX_DEFINITION_LENGTH);

export const importRestApiSchema = z.object({
  body: definition,
  endpointType: z.enum(['REGIONAL', 'EDGE', 'PRIVATE']),
  failOnWarnings: z.boolean(),
});

export const importHttpApiSchema = z.object({
  body: definition.refine(isJson, 'Enter the definition as JSON'),
  failOnWarnings: z.boolean(),
});

/** POST /imports/rest and /imports/http create a new API from an OpenAPI definition. */
export function createApiImportRoutes(service: ApiImportService) {
  return new Hono()
    .post('/rest', validate('json', importRestApiSchema), async (context) => {
      const { api, warnings } = await service.importRestApi(context.req.valid('json'));
      return context.json({ restApi: api, warnings }, 201);
    })
    .post('/http', validate('json', importHttpApiSchema), async (context) => {
      const { api, warnings } = await service.importHttpApi(context.req.valid('json'));
      return context.json({ api, warnings }, 201);
    });
}
