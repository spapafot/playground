import { ListBucketsCommand } from '@aws-sdk/client-s3';
import { Hono } from 'hono';
import { validate } from '../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../shared/metrics-query.js';
import { createFirehoseStream } from './create-stream-service.js';
import type { FirehoseContext } from './firehose-common.js';
import { getStreamMetrics } from './metrics-service.js';
import { putRecords } from './records-service.js';
import {
  backupChangeSchema,
  createRoleSchema,
  createStreamSchema,
  destinationChangeSchema,
  encryptionChangeSchema,
  errorLoggingChangeSchema,
  putRecordsSchema,
  saveTagsSchema,
  serviceRoleChangeSchema,
  transformationChangeSchema,
} from './schemas.js';
import { createFirehoseRole, deleteFirehoseRole, listFirehoseRoles } from './stream-permissions.js';
import {
  saveBackup,
  saveDestination,
  saveEncryption,
  saveErrorLogging,
  saveServiceRole,
  saveStreamTags,
  saveTransformation,
} from './stream-settings-service.js';
import { deleteFirehoseStream, getFirehoseStream, listFirehoseStreams } from './streams-service.js';

/** What the forms choose from. */
function createLookupRoutes(context: FirehoseContext) {
  return new Hono()
    .get('/service-roles', async (c) => c.json({ roles: await listFirehoseRoles(context) }))
    .post('/service-roles', validate('json', createRoleSchema), async (c) => {
      const role = await createFirehoseRole(context, c.req.valid('json').roleName);
      return c.json({ role }, 201);
    })
    .delete('/service-roles/:roleName', async (c) => {
      await deleteFirehoseRole(context, c.req.param('roleName'));
      return c.body(null, 204);
    })
    .get('/s3-buckets', async (c) => {
      const { Buckets: buckets = [] } = await context.s3().send(new ListBucketsCommand({}));
      return c.json({
        buckets: buckets.map((bucket) => ({
          name: bucket.Name ?? '',
          createdAt: bucket.CreationDate?.toISOString() ?? null,
        })),
      });
    });
}

function createSettingsRoutes(context: FirehoseContext) {
  return new Hono()
    .put('/:name/transformation', validate('json', transformationChangeSchema), async (c) => {
      await saveTransformation(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    })
    .put('/:name/destination', validate('json', destinationChangeSchema), async (c) => {
      await saveDestination(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    })
    .put('/:name/backup', validate('json', backupChangeSchema), async (c) => {
      await saveBackup(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    })
    .put('/:name/encryption', validate('json', encryptionChangeSchema), async (c) => {
      await saveEncryption(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    })
    .put('/:name/error-logging', validate('json', errorLoggingChangeSchema), async (c) => {
      await saveErrorLogging(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    })
    .put('/:name/service-role', validate('json', serviceRoleChangeSchema), async (c) => {
      await saveServiceRole(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    })
    .put('/:name/tags', validate('json', saveTagsSchema), async (c) => {
      await saveStreamTags(context, c.req.param('name'), c.req.valid('json'));
      return c.body(null, 204);
    });
}

export function createFirehoseRoutes(context: FirehoseContext) {
  return new Hono()
    .route('/', createLookupRoutes(context))
    .get('/streams', async (c) => c.json({ streams: await listFirehoseStreams(context) }))
    .post('/streams', validate('json', createStreamSchema), async (c) => {
      const stream = await createFirehoseStream(context, c.req.valid('json'));
      return c.json({ stream }, 201);
    })
    .get('/streams/:name', async (c) =>
      c.json({ stream: await getFirehoseStream(context, c.req.param('name')) }),
    )
    .delete('/streams/:name', async (c) => {
      await deleteFirehoseStream(context, c.req.param('name'));
      return c.body(null, 204);
    })
    .route('/streams', createSettingsRoutes(context))
    .post('/streams/:name/records', validate('json', putRecordsSchema), async (c) => {
      const { records } = c.req.valid('json');
      return c.json({ result: await putRecords(context, c.req.param('name'), records) });
    })
    .get('/streams/:name/metrics', validate('query', metricsQuerySchema), async (c) => {
      const window = toMetricWindow(c.req.valid('query'));
      return c.json({ metrics: await getStreamMetrics(context, c.req.param('name'), window) });
    });
}
