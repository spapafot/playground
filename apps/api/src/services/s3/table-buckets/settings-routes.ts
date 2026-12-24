import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import { serverAccessLoggingBodySchema } from '../shared/server-access-logging.js';
import {
  getTableBucketLogging,
  hasRequestMetrics,
  putTableBucketLogging,
  putTableBucketStorageClass,
  setRequestMetrics,
} from './table-bucket-settings.js';
import {
  deleteTableBucketReplication,
  deleteTableReplication,
  getTableBucketReplication,
  getTableReplication,
  putTableBucketReplication,
  putTableReplication,
  saveReplicationSchema,
} from './table-replication.js';
import type { TableId } from './tables-service.js';

const BUCKET_PATH = '/table-buckets/:bucket';
const TABLE_PATH = `${BUCKET_PATH}/tables/:namespace/:table`;

function readTableId(c: Context<object, `${typeof TABLE_PATH}/replication`>): TableId {
  return {
    bucketName: c.req.param('bucket'),
    namespace: c.req.param('namespace'),
    name: c.req.param('table'),
  };
}

/** Logging, request metrics, storage class and replication of table buckets and tables. */
export const createTableSettingsRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get(`${BUCKET_PATH}/logging`, async (c) =>
      c.json({ logging: await getTableBucketLogging(context, c.req.param('bucket')) }),
    )
    .put(`${BUCKET_PATH}/logging`, validate('json', serverAccessLoggingBodySchema), async (c) => {
      const { logging, loaded } = c.req.valid('json');
      await putTableBucketLogging(context, c.req.param('bucket'), logging, loaded);
      return c.body(null, 204);
    })
    .get(`${BUCKET_PATH}/request-metrics`, async (c) =>
      c.json({ isEnabled: await hasRequestMetrics(context, c.req.param('bucket')) }),
    )
    .put(
      `${BUCKET_PATH}/request-metrics`,
      validate('json', z.object({ isEnabled: z.boolean() })),
      async (c) => {
        await setRequestMetrics(context, c.req.param('bucket'), c.req.valid('json').isEnabled);
        return c.body(null, 204);
      },
    )
    .put(
      `${BUCKET_PATH}/storage-class`,
      validate('json', z.object({ storageClass: z.enum(['STANDARD', 'INTELLIGENT_TIERING']) })),
      async (c) => {
        const { storageClass } = c.req.valid('json');
        await putTableBucketStorageClass(context, c.req.param('bucket'), storageClass);
        return c.body(null, 204);
      },
    )
    .get(`${BUCKET_PATH}/replication`, async (c) =>
      c.json({ replication: await getTableBucketReplication(context, c.req.param('bucket')) }),
    )
    .put(`${BUCKET_PATH}/replication`, validate('json', saveReplicationSchema), async (c) => {
      const { loaded, ...input } = c.req.valid('json');
      await putTableBucketReplication(context, c.req.param('bucket'), input, loaded);
      return c.body(null, 204);
    })
    .delete(`${BUCKET_PATH}/replication`, async (c) => {
      await deleteTableBucketReplication(context, c.req.param('bucket'));
      return c.body(null, 204);
    })
    .get(`${TABLE_PATH}/replication`, async (c) =>
      c.json({ replication: await getTableReplication(context, readTableId(c)) }),
    )
    .put(`${TABLE_PATH}/replication`, validate('json', saveReplicationSchema), async (c) => {
      const { loaded, ...input } = c.req.valid('json');
      await putTableReplication(context, readTableId(c), input, loaded);
      return c.body(null, 204);
    })
    .delete(`${TABLE_PATH}/replication`, async (c) => {
      await deleteTableReplication(context, readTableId(c));
      return c.body(null, 204);
    });
