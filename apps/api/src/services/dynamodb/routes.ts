import { Hono } from 'hono';
import { createBackupsRoutes } from './backups/routes.js';
import { createBackupsService } from './backups/backups-service.js';
import { createBulkOperationsRoutes } from './bulk-operations/routes.js';
import { createBulkOperationsService } from './bulk-operations/bulk-operations-service.js';
import type { DynamodbContext } from './dynamodb-context.js';
import { createExportsRoutes } from './exports/routes.js';
import { createExportsService } from './exports/exports-service.js';
import { createImportsRoutes } from './imports/routes.js';
import { createImportsService } from './imports/imports-service.js';
import { createIndexesRoutes } from './indexes/routes.js';
import { createIndexesService } from './indexes/indexes-service.js';
import { createItemsRoutes } from './items/routes.js';
import { createItemsService } from './items/items-service.js';
import { createPartiqlRoutes } from './partiql/routes.js';
import { createPartiqlService } from './partiql/partiql-service.js';
import { createPoliciesRoutes } from './policies/routes.js';
import { createPoliciesService } from './policies/policies-service.js';
import { createSharedRoutes } from './shared/routes.js';
import { createStreamsRoutes } from './streams/routes.js';
import { createStreamsService } from './streams/streams-service.js';
import { createTablesRoutes } from './tables/routes.js';
import { createTablesService } from './tables/tables-service.js';

/**
 * Each area owns one folder and defines its full paths (/tables, /tables/:name/scan ...), so
 * they are all mounted at the module root.
 */
export function createDynamodbRoutes(context: DynamodbContext): Hono {
  return new Hono()
    .route('/', createTablesRoutes(createTablesService(context)))
    .route('/', createItemsRoutes(createItemsService(context)))
    .route('/', createPoliciesRoutes(createPoliciesService(context)))
    .route('/', createIndexesRoutes(createIndexesService(context)))
    .route('/', createStreamsRoutes(createStreamsService(context)))
    .route('/', createBackupsRoutes(createBackupsService(context)))
    .route('/', createExportsRoutes(createExportsService(context)))
    .route('/', createImportsRoutes(createImportsService(context)))
    .route('/', createBulkOperationsRoutes(createBulkOperationsService(context)))
    .route('/', createPartiqlRoutes(createPartiqlService(context)))
    .route('/', createSharedRoutes(context));
}
