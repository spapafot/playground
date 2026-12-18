import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { KEY_TYPES } from '../dynamodb-expressions.js';
import type { TablesService } from './tables-service.js';

const MIN_TABLE_NAME_LENGTH = 3;
const MAX_NAME_LENGTH = 255;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_TAG_COUNT = 50;

const tableNameSchema = z
  .string()
  .min(MIN_TABLE_NAME_LENGTH)
  .max(MAX_NAME_LENGTH)
  .regex(/^[A-Za-z0-9_.-]+$/, 'Table names use letters, numbers, _, - and .');

const keyAttributeSchema = z.object({
  name: z.string().min(1).max(MAX_NAME_LENGTH),
  type: z.enum(KEY_TYPES),
});

const billingModeSchema = z.enum(['PAY_PER_REQUEST', 'PROVISIONED']);
const capacitySchema = z.number().int().min(1);

const tagsSchema = z
  .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
  .refine((tags) => Object.keys(tags).length <= MAX_TAG_COUNT, {
    message: `A table can have at most ${MAX_TAG_COUNT} tags`,
  });

const hasProvisionedCapacity = (input: {
  billingMode?: string;
  readCapacity?: number;
  writeCapacity?: number;
}) =>
  input.billingMode !== 'PROVISIONED' ||
  (input.readCapacity !== undefined && input.writeCapacity !== undefined);

const PROVISIONED_CAPACITY_MESSAGE = {
  message: 'Provisioned capacity needs readCapacity and writeCapacity',
};

const createTableSchema = z
  .object({
    name: tableNameSchema,
    partitionKey: keyAttributeSchema,
    sortKey: keyAttributeSchema.optional(),
    billingMode: billingModeSchema.default('PAY_PER_REQUEST'),
    readCapacity: capacitySchema.optional(),
    writeCapacity: capacitySchema.optional(),
    tableClass: z.enum(['STANDARD', 'STANDARD_INFREQUENT_ACCESS']).default('STANDARD'),
    deletionProtection: z.boolean().default(false),
    tags: tagsSchema.default({}),
  })
  .refine(hasProvisionedCapacity, PROVISIONED_CAPACITY_MESSAGE)
  .refine((input) => input.sortKey?.name !== input.partitionKey.name, {
    message: 'The sort key must differ from the partition key',
  });

const updateTableSchema = z
  .object({
    billingMode: billingModeSchema.optional(),
    readCapacity: capacitySchema.optional(),
    writeCapacity: capacitySchema.optional(),
    deletionProtection: z.boolean().optional(),
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: 'Provide at least one setting to change',
  })
  .refine(hasProvisionedCapacity, PROVISIONED_CAPACITY_MESSAGE);

const timeToLiveSchema = z.object({
  enabled: z.boolean(),
  attributeName: z.string().min(1).max(MAX_NAME_LENGTH),
});

const tableTagsSchema = z.object({ tags: tagsSchema });

/** Tables: list, create, settings, TTL, tags and the live item count (/tables). */
export function createTablesRoutes(service: TablesService): Hono {
  return new Hono()
    .get('/tables', async (context) => context.json({ tables: await service.listTables() }))
    .post('/tables', validate('json', createTableSchema), async (context) => {
      const input = context.req.valid('json');
      await service.createTable(input);
      return context.json({ name: input.name }, 201);
    })
    .get('/tables/:name', async (context) =>
      context.json({ table: await service.getTable(context.req.param('name')) }),
    )
    .patch('/tables/:name', validate('json', updateTableSchema), async (context) => {
      await service.updateTable(context.req.param('name'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .delete('/tables/:name', async (context) => {
      await service.deleteTable(context.req.param('name'));
      return context.body(null, 204);
    })
    .put('/tables/:name/ttl', validate('json', timeToLiveSchema), async (context) => {
      await service.updateTimeToLive(context.req.param('name'), context.req.valid('json'));
      return context.body(null, 204);
    })
    .put('/tables/:name/tags', validate('json', tableTagsSchema), async (context) => {
      await service.setTags(context.req.param('name'), context.req.valid('json').tags);
      return context.body(null, 204);
    })
    .post('/tables/:name/item-count', async (context) =>
      context.json({ count: await service.countItems(context.req.param('name')) }),
    );
}
