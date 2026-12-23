import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { EcsContext } from '../ecs-context.js';
import {
  createCluster,
  deleteCluster,
  getCluster,
  listClusters,
  setClusterTags,
  updateCluster,
} from './clusters-service.js';
import { namespaceSchema } from '../cloud-map/namespace-schema.js';
import { ecsNameSchema, tagMapSchema, tagsBodySchema } from '../ecs-common.js';

const MAX_KMS_KEY_LENGTH = 2048;
const MAX_LOG_NAME_LENGTH = 512;

const optionalText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .nullish()
    .transform((value) => value || null);

const executeCommandSchema = z
  .object({
    kmsKeyId: optionalText(MAX_KMS_KEY_LENGTH),
    logging: z.enum(['DEFAULT', 'OVERRIDE', 'NONE']),
    cloudWatchLogGroupName: optionalText(MAX_LOG_NAME_LENGTH),
    s3BucketName: optionalText(MAX_LOG_NAME_LENGTH),
    s3KeyPrefix: optionalText(MAX_LOG_NAME_LENGTH),
  })
  .refine(
    (settings) =>
      settings.logging !== 'OVERRIDE' ||
      settings.cloudWatchLogGroupName !== null ||
      settings.s3BucketName !== null,
    { message: 'Override logging needs a CloudWatch log group or an S3 bucket' },
  );

const managedStorageSchema = z.object({
  kmsKeyId: optionalText(MAX_KMS_KEY_LENGTH),
  fargateEphemeralStorageKmsKeyId: optionalText(MAX_KMS_KEY_LENGTH),
});

const clusterSettingsSchema = z.object({
  containerInsights: z.enum(['enhanced', 'enabled', 'disabled']),
  executeCommand: executeCommandSchema.nullable().default(null),
  managedStorage: managedStorageSchema.nullable().default(null),
  defaultNamespace: namespaceSchema.nullable().optional(),
});

const createClusterSchema = clusterSettingsSchema.extend({
  clusterName: ecsNameSchema,
  tags: tagMapSchema.default({}),
});

/** Clusters: list, create, update, delete and tags (/clusters). */
export function createClustersRoutes(context: EcsContext): Hono {
  const routes = new Hono();

  routes.get('/clusters', async (c) => c.json({ clusters: await listClusters(context) }));

  routes.post('/clusters', validate('json', createClusterSchema), async (c) => {
    const cluster = await createCluster(context, c.req.valid('json'));
    return c.json({ cluster }, 201);
  });

  routes.get('/clusters/:cluster', async (c) =>
    c.json({ cluster: await getCluster(context, c.req.param('cluster')) }),
  );

  routes.patch('/clusters/:cluster', validate('json', clusterSettingsSchema), async (c) => {
    const cluster = await updateCluster(context, c.req.param('cluster'), c.req.valid('json'));
    return c.json({ cluster });
  });

  routes.delete('/clusters/:cluster', async (c) => {
    await deleteCluster(context, c.req.param('cluster'));
    return c.body(null, 204);
  });

  routes.put('/clusters/:cluster/tags', validate('json', tagsBodySchema), async (c) => {
    await setClusterTags(context, c.req.param('cluster'), c.req.valid('json').tags);
    return c.body(null, 204);
  });

  return routes;
}
