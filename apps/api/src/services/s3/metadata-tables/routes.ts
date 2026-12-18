import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import { loadSection } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import {
  createMetadataConfiguration,
  createMetadataTablesSchema,
  deleteMetadataConfiguration,
  getMetadataConfiguration,
  inventoryTableSchema,
  journalTableSchema,
  setInventoryTable,
  setJournalRecordExpiration,
} from './metadata-tables-service.js';

const CONFIGURATION_PATH = '/buckets/:bucket/metadata-configuration';

/** The Metadata tab: the journal table and the live inventory table of a bucket. */
export function createMetadataTablesRoutes(context: S3Context): Hono {
  const routes = new Hono();

  routes.get(CONFIGURATION_PATH, async (c) => {
    const bucket = c.req.param('bucket');
    return c.json({
      metadataConfiguration: await loadSection(
        () => getMetadataConfiguration(context, bucket),
        null,
      ),
    });
  });

  routes.post(CONFIGURATION_PATH, validate('json', createMetadataTablesSchema), async (c) => {
    const bucket = c.req.param('bucket');
    await createMetadataConfiguration(context, bucket, c.req.valid('json'));
    return c.json({ bucket }, 201);
  });

  routes.put(
    `${CONFIGURATION_PATH}/journal-table`,
    validate('json', journalTableSchema),
    async (c) => {
      const { recordExpirationDays } = c.req.valid('json');
      await setJournalRecordExpiration(context, c.req.param('bucket'), recordExpirationDays);
      return c.body(null, 204);
    },
  );

  routes.put(
    `${CONFIGURATION_PATH}/inventory-table`,
    validate('json', inventoryTableSchema),
    async (c) => {
      await setInventoryTable(context, c.req.param('bucket'), c.req.valid('json'));
      return c.body(null, 204);
    },
  );

  routes.delete(CONFIGURATION_PATH, async (c) => {
    await deleteMetadataConfiguration(context, c.req.param('bucket'));
    return c.body(null, 204);
  });

  return routes;
}
