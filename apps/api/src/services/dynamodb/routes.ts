import { Hono } from 'hono';
import type { DynamodbContext } from './dynamodb-context.js';
import { createItemsRoutes } from './items/routes.js';
import { createItemsService } from './items/items-service.js';
import { createTablesRoutes } from './tables/routes.js';
import { createTablesService } from './tables/tables-service.js';

/**
 * Each area owns one folder and defines its full paths (/tables, /tables/:name/scan ...), so
 * they are all mounted at the module root.
 */
export function createDynamodbRoutes(context: DynamodbContext): Hono {
  return new Hono()
    .route('/', createTablesRoutes(createTablesService(context)))
    .route('/', createItemsRoutes(createItemsService(context)));
}
