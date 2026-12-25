import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { itemSchema } from '../attribute-codec.js';
import {
  FILTER_CONDITIONS,
  FILTER_VALUE_TYPES,
  SORT_KEY_CONDITIONS,
} from '../dynamodb-expressions.js';
import type { ItemsService } from './items-service.js';

const DEFAULT_PAGE_LIMIT = 50;
const MAX_PAGE_LIMIT = 1000;
const MAX_FILTERS = 50;
const MAX_PROJECTED_ATTRIBUTES = 100;
const MAX_DELETE_KEYS = 100;
const MAX_VECTOR_DIMENSIONS = 4096;
const MAX_TOP_K = 100;
const DEFAULT_TOP_K = 10;

const filterSchema = z.object({
  attributeName: z.string().min(1),
  condition: z.enum(FILTER_CONDITIONS),
  type: z.enum(FILTER_VALUE_TYPES),
  value: z.string().optional(),
  value2: z.string().optional(),
});

const scanSchema = z.object({
  indexName: z.string().min(1).optional(),
  projection: z.array(z.string().min(1)).max(MAX_PROJECTED_ATTRIBUTES).optional(),
  filters: z.array(filterSchema).max(MAX_FILTERS).default([]),
  limit: z.number().int().min(1).max(MAX_PAGE_LIMIT).default(DEFAULT_PAGE_LIMIT),
  nextToken: z.string().min(1).optional(),
});

const querySchema = scanSchema.extend({
  partitionKeyValue: z.string(),
  sortKey: z
    .object({
      condition: z.enum(SORT_KEY_CONDITIONS),
      value: z.string(),
      value2: z.string().optional(),
    })
    .optional(),
  scanIndexForward: z.boolean().optional(),
});

const nonEmptyItemSchema = itemSchema.refine((item) => Object.keys(item).length > 0, {
  message: 'An item needs at least its key attributes',
});

const vectorSearchSchema = z.object({
  indexName: z.string().min(1),
  vector: z.array(z.number().finite()).min(1).max(MAX_VECTOR_DIMENSIONS),
  topK: z.number().int().min(1).max(MAX_TOP_K).default(DEFAULT_TOP_K),
});

const getItemSchema = z.object({ key: nonEmptyItemSchema });
const putItemSchema = z.object({
  item: nonEmptyItemSchema,
  mode: z.enum(['create', 'replace']),
  /** With "replace": the item that the page was opened with. Only the difference is saved. */
  loaded: nonEmptyItemSchema.optional(),
});
const deleteItemsSchema = z.object({
  keys: z.array(nonEmptyItemSchema).min(1).max(MAX_DELETE_KEYS),
});

/** Items of one table: scan, query, get, put and delete (/tables/:name/...). */
export function createItemsRoutes(service: ItemsService): Hono {
  return new Hono()
    .post('/tables/:name/scan', validate('json', scanSchema), async (context) =>
      context.json(await service.scan(context.req.param('name'), context.req.valid('json'))),
    )
    .post('/tables/:name/query', validate('json', querySchema), async (context) =>
      context.json(await service.query(context.req.param('name'), context.req.valid('json'))),
    )
    .post('/tables/:name/items/get', validate('json', getItemSchema), async (context) => {
      const item = await service.getItem(context.req.param('name'), context.req.valid('json').key);
      return context.json({ item });
    })
    .put('/tables/:name/items', validate('json', putItemSchema), async (context) => {
      const { item, mode, loaded } = context.req.valid('json');
      await service.putItem(context.req.param('name'), item, mode, loaded);
      return context.body(null, 204);
    })
    .post('/tables/:name/items/delete', validate('json', deleteItemsSchema), async (context) => {
      const deleted = await service.deleteItems(
        context.req.param('name'),
        context.req.valid('json').keys,
      );
      return context.json({ deleted });
    })
    .post('/tables/:name/vector-search', validate('json', vectorSearchSchema), async (context) =>
      context.json({
        results: await service.searchVectors(context.req.param('name'), context.req.valid('json')),
      }),
    );
}
