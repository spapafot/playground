import type { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import {
  functionCodeSchema,
  functionDetailFields,
  loadedSchema,
  newFunctionSchema,
  tagsSchema,
} from '../cloudfront-schemas.js';
import { createFunctionsService } from './functions-service.js';

const CREATED = 201;
const NO_CONTENT = 204;

const viewerEventSchema = z.enum(['viewerRequestFunction', 'viewerResponseFunction']);
const associationSchema = z.object({
  distributionId: z.string().min(1),
  pathPattern: z.string().min(1).nullable(),
  event: viewerEventSchema,
});

function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

const testSchema = z.object({
  stage: z.enum(['DEVELOPMENT', 'LIVE']),
  event: z.string().refine(isJsonObject, 'Enter the event as a JSON object'),
});

export function createFunctionRoutes(getClient: () => CloudFrontClient) {
  const functions = createFunctionsService(getClient);
  return new Hono()
    .get('/', async (c) => c.json({ functions: await functions.listFunctions() }))
    .post('/', validate('json', newFunctionSchema), async (c) => {
      const input = c.req.valid('json');
      await functions.createFunction(input);
      return c.json({ function: { name: input.name } }, CREATED);
    })
    .get('/:name', async (c) =>
      c.json({ function: await functions.getFunction(c.req.param('name')) }),
    )
    .delete('/:name', async (c) => {
      await functions.deleteFunction(c.req.param('name'));
      return c.body(null, NO_CONTENT);
    })
    .put(
      '/:name/details',
      validate('json', editBody(functionDetailFields, loadedSchema(functionDetailFields))),
      async (c) => {
        await functions.updateDetails(c.req.param('name'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .put(
      '/:name/code',
      validate('json', z.object({ code: functionCodeSchema, loaded: z.string().optional() })),
      async (c) => {
        await functions.updateCode(c.req.param('name'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .put(
      '/:name/tags',
      validate(
        'json',
        z.object({ tags: tagsSchema, loaded: z.record(z.string(), z.string()).optional() }),
      ),
      async (c) => {
        await functions.updateTags(c.req.param('name'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .post('/:name/test', validate('json', testSchema), async (c) =>
      c.json({
        testResult: await functions.testFunction(c.req.param('name'), c.req.valid('json')),
      }),
    )
    .post('/:name/publish', validate('json', z.object({ eTag: z.string().min(1) })), async (c) => {
      await functions.publishFunction(c.req.param('name'), c.req.valid('json').eTag);
      return c.body(null, NO_CONTENT);
    })
    .post('/:name/associations', validate('json', associationSchema), async (c) => {
      const association = c.req.valid('json');
      await functions.addAssociation(c.req.param('name'), association);
      return c.json({ association }, CREATED);
    })
    .delete(
      '/:name/associations',
      validate(
        'query',
        z.object({
          distributionId: z.string().min(1),
          pathPattern: z.string().min(1).optional(),
          event: viewerEventSchema,
        }),
      ),
      async (c) => {
        const { pathPattern = null, ...place } = c.req.valid('query');
        await functions.removeAssociation(c.req.param('name'), { ...place, pathPattern });
        return c.body(null, NO_CONTENT);
      },
    );
}
