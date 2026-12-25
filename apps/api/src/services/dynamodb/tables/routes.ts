import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import {
  createTableSchema,
  tableTagsSchema,
  timeToLiveSchema,
  updateTableSchema,
} from './table-schemas.js';
import type { TablesService } from './tables-service.js';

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
      const { tags, loaded } = context.req.valid('json');
      await service.setTags(context.req.param('name'), tags, loaded);
      return context.body(null, 204);
    })
    .post('/tables/:name/item-count', async (context) =>
      context.json({ count: await service.countItems(context.req.param('name')) }),
    );
}
