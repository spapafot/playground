import { Hono } from 'hono';
import { createAccessAnalyzerRoutes } from './access-analyzer/routes.js';
import { createAccessGrantsRoutes } from './access-grants/routes.js';
import { createAccessPointsRoutes } from './access-points/routes.js';
import { createAccountSettingsRoutes } from './account-settings/routes.js';
import { createBatchOperationsRoutes } from './batch-operations/routes.js';
import { createDirectoryBucketsRoutes } from './directory-buckets/routes.js';
import { createFileSystemsRoutes } from './file-systems/routes.js';
import { createStorageLensGroupsRoutes } from './storage-lens-groups/routes.js';
import { createStorageLensRoutes } from './storage-lens/routes.js';
import { createTableStorageLensRoutes } from './storage-lens/table-routes.js';
import { createTableBucketsRoutes } from './table-buckets/routes.js';
import { createVectorBucketsRoutes } from './vector-buckets/routes.js';
import { createBucketOptionRoutes } from './shared/bucket-options.js';
import type { S3AreaContext, S3AreaRoutes } from './shared/s3-area-context.js';

/** The S3 areas beside buckets and objects. Each defines its full paths, so order is free. */
const AREA_ROUTES: readonly S3AreaRoutes[] = [
  createAccessPointsRoutes,
  createBatchOperationsRoutes,
  createAccountSettingsRoutes,
  createDirectoryBucketsRoutes,
  createTableBucketsRoutes,
  createVectorBucketsRoutes,
  createFileSystemsRoutes,
  createBucketOptionRoutes,
  createAccessGrantsRoutes,
  createAccessAnalyzerRoutes,
  createStorageLensRoutes,
  createTableStorageLensRoutes,
  createStorageLensGroupsRoutes,
];

export function createS3AreaRoutes(context: S3AreaContext): Hono {
  const routes = new Hono();
  for (const createRoutes of AREA_ROUTES) {
    routes.route('/', createRoutes(context));
  }
  return routes;
}
