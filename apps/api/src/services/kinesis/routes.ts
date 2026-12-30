import { Hono } from 'hono';
import { validate } from '../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../shared/metrics-query.js';
import {
  deregisterStreamConsumer,
  listStreamConsumers,
  registerStreamConsumer,
  resolveConsumerArn,
} from './consumers-service.js';
import type { KinesisContext } from './kinesis-common.js';
import { getStreamMetrics } from './metrics-service.js';
import { listShards, readRecords } from './records-service.js';
import {
  capacityModeChangeSchema,
  createStreamSchema,
  encryptionChangeSchema,
  readPositionSchema,
  recordDistributionChangeSchema,
  recordSizeChangeSchema,
  registerConsumerSchema,
  retentionChangeSchema,
  savePolicySchema,
  saveTagsSchema,
  shardCountChangeSchema,
  shardLevelMetricsChangeSchema,
} from './schemas.js';
import {
  deleteSharingPolicy,
  readPolicyText,
  saveSharingPolicy,
} from './sharing-policy-service.js';
import {
  saveCapacityMode,
  saveEncryption,
  saveMaxRecordSize,
  saveRecordDistribution,
  saveRetentionPeriod,
  saveShardCount,
  saveShardLevelMetrics,
  saveStreamTags,
} from './stream-settings-service.js';
import {
  createDataStream,
  deleteDataStream,
  getDataStream,
  getStreamLimits,
  listDataStreams,
  readStream,
} from './streams-service.js';

export function createKinesisRoutes(context: KinesisContext) {
  return (
    new Hono()
      .get('/streams', async (c) => c.json({ streams: await listDataStreams(context) }))
      .post('/streams', validate('json', createStreamSchema), async (c) => {
        const stream = await createDataStream(context, c.req.valid('json'));
        return c.json({ stream }, 201);
      })
      .get('/streams/:name', async (c) =>
        c.json({ stream: await getDataStream(context, c.req.param('name')) }),
      )
      .delete('/streams/:name', async (c) => {
        await deleteDataStream(context, c.req.param('name'));
        return c.body(null, 204);
      })
      .get('/limits', async (c) => c.json({ limits: await getStreamLimits(context) }))
      // One route per setting, because Kinesis changes them one at a time
      .put(
        '/streams/:name/capacity-mode',
        validate('json', capacityModeChangeSchema),
        async (c) => {
          await saveCapacityMode(context, c.req.param('name'), c.req.valid('json'));
          return c.body(null, 204);
        },
      )
      .put('/streams/:name/shard-count', validate('json', shardCountChangeSchema), async (c) => {
        await saveShardCount(context, c.req.param('name'), c.req.valid('json'));
        return c.body(null, 204);
      })
      .put(
        '/streams/:name/max-record-size',
        validate('json', recordSizeChangeSchema),
        async (c) => {
          await saveMaxRecordSize(context, c.req.param('name'), c.req.valid('json'));
          return c.body(null, 204);
        },
      )
      .put(
        '/streams/:name/record-distribution',
        validate('json', recordDistributionChangeSchema),
        async (c) => {
          await saveRecordDistribution(context, c.req.param('name'), c.req.valid('json'));
          return c.body(null, 204);
        },
      )
      .put(
        '/streams/:name/retention-period',
        validate('json', retentionChangeSchema),
        async (c) => {
          await saveRetentionPeriod(context, c.req.param('name'), c.req.valid('json'));
          return c.body(null, 204);
        },
      )
      .put('/streams/:name/encryption', validate('json', encryptionChangeSchema), async (c) => {
        await saveEncryption(context, c.req.param('name'), c.req.valid('json'));
        return c.body(null, 204);
      })
      .put(
        '/streams/:name/shard-level-metrics',
        validate('json', shardLevelMetricsChangeSchema),
        async (c) => {
          await saveShardLevelMetrics(context, c.req.param('name'), c.req.valid('json'));
          return c.body(null, 204);
        },
      )
      .put('/streams/:name/tags', validate('json', saveTagsSchema), async (c) => {
        await saveStreamTags(context, c.req.param('name'), c.req.valid('json'));
        return c.body(null, 204);
      })
      .get('/streams/:name/policy', async (c) => {
        const { arn } = await readStream(context, c.req.param('name'));
        return c.json({ policy: await readPolicyText(context, arn) });
      })
      .put('/streams/:name/policy', validate('json', savePolicySchema), async (c) => {
        const { arn } = await readStream(context, c.req.param('name'));
        await saveSharingPolicy(context, arn, c.req.valid('json'));
        return c.body(null, 204);
      })
      .delete('/streams/:name/policy', async (c) => {
        const { arn } = await readStream(context, c.req.param('name'));
        await deleteSharingPolicy(context, arn);
        return c.body(null, 204);
      })
      .get('/streams/:name/consumers', async (c) =>
        c.json({ consumers: await listStreamConsumers(context, c.req.param('name')) }),
      )
      .post('/streams/:name/consumers', validate('json', registerConsumerSchema), async (c) => {
        const { name } = c.req.valid('json');
        const consumer = await registerStreamConsumer(context, c.req.param('name'), name);
        return c.json({ consumer }, 201);
      })
      .delete('/streams/:name/consumers/:id', async (c) => {
        await deregisterStreamConsumer(context, c.req.param('name'), c.req.param('id'));
        return c.body(null, 204);
      })
      .get('/streams/:name/consumers/:id/policy', async (c) => {
        const arn = await resolveConsumerArn(context, c.req.param('name'), c.req.param('id'));
        return c.json({ policy: await readPolicyText(context, arn) });
      })
      .put('/streams/:name/consumers/:id/policy', validate('json', savePolicySchema), async (c) => {
        const arn = await resolveConsumerArn(context, c.req.param('name'), c.req.param('id'));
        await saveSharingPolicy(context, arn, c.req.valid('json'));
        return c.body(null, 204);
      })
      .delete('/streams/:name/consumers/:id/policy', async (c) => {
        const arn = await resolveConsumerArn(context, c.req.param('name'), c.req.param('id'));
        await deleteSharingPolicy(context, arn);
        return c.body(null, 204);
      })
      .get('/streams/:name/shards', async (c) =>
        c.json({ shards: await listShards(context, c.req.param('name')) }),
      )
      // Not GET: an iterator is too long and too short-lived for an address
      .post('/streams/:name/records/read', validate('json', readPositionSchema), async (c) =>
        c.json(await readRecords(context, c.req.param('name'), c.req.valid('json'))),
      )
      .get('/streams/:name/metrics', validate('query', metricsQuerySchema), async (c) => {
        const window = toMetricWindow(c.req.valid('query'));
        return c.json({ metrics: await getStreamMetrics(context, c.req.param('name'), window) });
      })
  );
}
