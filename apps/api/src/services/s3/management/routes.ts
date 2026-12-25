import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { listServiceRoles } from '../../shared/service-role.js';
import type { S3Context } from '../s3-context.js';
import { deleteNamesSchema } from '../s3-named-items.js';
import {
  deleteInventoryConfiguration,
  putInventoryConfiguration,
  putInventoryConfigurationSchema,
} from './inventory.js';
import {
  deleteLifecycleRules,
  saveLifecycleRule,
  setLifecycleRuleEnabled,
  setTransitionMinimumSize,
} from './lifecycle.js';
import {
  editLifecycleRuleSchema,
  lifecycleRuleSchema,
  transitionMinimumSizeSchema,
} from './lifecycle-schemas.js';
import { getBucketManagement } from './management-service.js';
import {
  deleteReplicationRules,
  saveReplicationRule,
  setReplicationRuleEnabled,
} from './replication.js';
import { saveReplicationRuleSchema } from './replication-schemas.js';

const LIFECYCLE_PATH = '/buckets/:bucket/lifecycle-rules';
const REPLICATION_PATH = '/buckets/:bucket/replication-rules';
const INVENTORY_PATH = '/buckets/:bucket/inventory-configurations';

const statusSchema = z.object({ enabled: z.boolean() });

function addLifecycleRoutes(routes: Hono, context: S3Context): void {
  routes.post(LIFECYCLE_PATH, validate('json', lifecycleRuleSchema), async (c) => {
    const rule = c.req.valid('json');
    await saveLifecycleRule(context, c.req.param('bucket'), rule, null);
    return c.json({ name: rule.name }, 201);
  });

  routes.put(`${LIFECYCLE_PATH}/:name`, validate('json', editLifecycleRuleSchema), async (c) => {
    const { bucket, name } = c.req.param();
    const { loaded, ...rule } = c.req.valid('json');
    await saveLifecycleRule(context, bucket, rule, name, loaded);
    return c.body(null, 204);
  });

  routes.put(`${LIFECYCLE_PATH}/:name/status`, validate('json', statusSchema), async (c) => {
    const { bucket, name } = c.req.param();
    await setLifecycleRuleEnabled(context, bucket, name, c.req.valid('json').enabled);
    return c.body(null, 204);
  });

  routes.delete(LIFECYCLE_PATH, validate('json', deleteNamesSchema), async (c) => {
    await deleteLifecycleRules(context, c.req.param('bucket'), c.req.valid('json').names);
    return c.body(null, 204);
  });

  routes.put(
    '/buckets/:bucket/transition-minimum-size',
    validate('json', transitionMinimumSizeSchema),
    async (c) => {
      const { transitionMinimumSize } = c.req.valid('json');
      await setTransitionMinimumSize(context, c.req.param('bucket'), transitionMinimumSize);
      return c.body(null, 204);
    },
  );
}

function addReplicationRoutes(routes: Hono, context: S3Context): void {
  routes.get('/replication/service-roles', async (c) =>
    c.json({ roles: await listServiceRoles(context.iam()) }),
  );

  routes.post(REPLICATION_PATH, validate('json', saveReplicationRuleSchema), async (c) => {
    const input = c.req.valid('json');
    await saveReplicationRule(context, c.req.param('bucket'), input, null);
    return c.json({ name: input.rule.name }, 201);
  });

  routes.put(
    `${REPLICATION_PATH}/:name`,
    validate('json', saveReplicationRuleSchema),
    async (c) => {
      const { bucket, name } = c.req.param();
      await saveReplicationRule(context, bucket, c.req.valid('json'), name);
      return c.body(null, 204);
    },
  );

  routes.put(`${REPLICATION_PATH}/:name/status`, validate('json', statusSchema), async (c) => {
    const { bucket, name } = c.req.param();
    await setReplicationRuleEnabled(context, bucket, name, c.req.valid('json').enabled);
    return c.body(null, 204);
  });

  routes.delete(REPLICATION_PATH, validate('json', deleteNamesSchema), async (c) => {
    await deleteReplicationRules(context, c.req.param('bucket'), c.req.valid('json').names);
    return c.body(null, 204);
  });
}

function addInventoryRoutes(routes: Hono, context: S3Context): void {
  routes.put(INVENTORY_PATH, validate('json', putInventoryConfigurationSchema), async (c) => {
    const { loaded, ...input } = c.req.valid('json');
    await putInventoryConfiguration(context, c.req.param('bucket'), input, loaded);
    return c.body(null, 204);
  });

  routes.delete(`${INVENTORY_PATH}/:name`, async (c) => {
    const { bucket, name } = c.req.param();
    await deleteInventoryConfiguration(context, bucket, name);
    return c.body(null, 204);
  });
}

/** The Management tab: lifecycle rules, replication rules and inventory configurations. */
export function createManagementRoutes(context: S3Context): Hono {
  const routes = new Hono();

  routes.get('/buckets/:bucket/management', async (c) =>
    c.json(await getBucketManagement(context, c.req.param('bucket'))),
  );
  addLifecycleRoutes(routes, context);
  addReplicationRoutes(routes, context);
  addInventoryRoutes(routes, context);

  return routes;
}
