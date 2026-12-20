import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import {
  globalIndexSchema,
  projectionSchema,
  resourceNameSchema,
} from '../tables/table-schemas.js';
import type { IndexesService } from './indexes-service.js';

const MAX_NAME_LENGTH = 255;
const MAX_DIMENSIONS = 4096;

const vectorIndexSchema = projectionSchema
  .extend({
    name: resourceNameSchema,
    vectorAttribute: z.string().min(1).max(MAX_NAME_LENGTH),
    dimensions: z.number().int().min(1).max(MAX_DIMENSIONS),
    distanceFunction: z.enum(['COSINE', 'EUCLIDEAN', 'DOT_PRODUCT']),
  })
  .refine((index) => index.projectionType !== 'INCLUDE' || index.nonKeyAttributes.length > 0, {
    message: 'An INCLUDE projection needs at least one attribute',
  });

/** Global and vector indexes of an existing table (/tables/:name/indexes). */
export function createIndexesRoutes(service: IndexesService): Hono {
  return new Hono()
    .post('/tables/:name/indexes', validate('json', globalIndexSchema), async (context) => {
      const index = context.req.valid('json');
      await service.createGlobalIndex(context.req.param('name'), index);
      return context.json({ name: index.name }, 201);
    })
    .delete('/tables/:name/indexes/:index', async (context) => {
      await service.deleteGlobalIndex(context.req.param('name'), context.req.param('index'));
      return context.body(null, 204);
    })
    .post('/tables/:name/vector-indexes', validate('json', vectorIndexSchema), async (context) => {
      const index = context.req.valid('json');
      await service.createVectorIndex(context.req.param('name'), index);
      return context.json({ name: index.name }, 201);
    })
    .delete('/tables/:name/vector-indexes/:index', async (context) => {
      await service.deleteVectorIndex(context.req.param('name'), context.req.param('index'));
      return context.body(null, 204);
    });
}
