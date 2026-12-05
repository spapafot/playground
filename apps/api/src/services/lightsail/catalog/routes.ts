import { Hono } from 'hono';
import type { LightsailContext } from '../lightsail-context.js';
import {
  getRegion,
  listBlueprints,
  listBucketBundles,
  listBundles,
  listContainerPowers,
  listDatabaseBlueprints,
  listDatabaseBundles,
  listDistributionPlans,
} from './catalog-service.js';

/** The read-only catalogs the create forms pick from. */
export function createCatalogRoutes(context: LightsailContext): Hono {
  return new Hono()
    .get('/catalog/region', async (c) => c.json({ region: await getRegion(context) }))
    .get('/catalog/blueprints', async (c) => c.json({ blueprints: await listBlueprints(context) }))
    .get('/catalog/bundles', async (c) => c.json({ bundles: await listBundles(context) }))
    .get('/catalog/database-blueprints', async (c) =>
      c.json({ blueprints: await listDatabaseBlueprints(context) }),
    )
    .get('/catalog/database-bundles', async (c) =>
      c.json({ bundles: await listDatabaseBundles(context) }),
    )
    .get('/catalog/bucket-bundles', async (c) =>
      c.json({ bundles: await listBucketBundles(context) }),
    )
    .get('/catalog/container-powers', async (c) =>
      c.json({ powers: await listContainerPowers(context) }),
    )
    .get('/catalog/distribution-bundles', async (c) =>
      c.json({ bundles: await listDistributionPlans(context) }),
    );
}
