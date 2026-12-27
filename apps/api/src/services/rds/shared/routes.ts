import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { RdsAreaRoutes } from '../rds-context.js';
import { SERVED_ENGINES } from './rds-dtos.js';
import {
  getDbCluster,
  getDbInstance,
  listDbClusters,
  listDbInstances,
  listEngineVersions,
  listOrderableInstanceClasses,
  listTags,
  updateTags,
} from './shared-service.js';

const MAX_TAGS = 50;

const engineVersionsQuerySchema = z.object({ engine: z.enum(SERVED_ENGINES).optional() });

const orderableQuerySchema = z.object({
  engine: z.enum(SERVED_ENGINES),
  engineVersion: z.string().min(1).optional(),
});

const tagsQuerySchema = z.object({ resourceArn: z.string().startsWith('arn:') });

const saveTagsSchema = z.object({
  resourceArn: z.string().startsWith('arn:'),
  loaded: z.array(z.object({ key: z.string(), value: z.string() })).optional(),
  tags: z
    .array(z.object({ key: z.string().min(1).max(128), value: z.string().max(256) }))
    .max(MAX_TAGS),
});

/**
 * Reads every area shares: instances, clusters, the engine catalog and tags. The areas add
 * their own actions on the same prefixes (for example POST /db-instances/:id/stop).
 */
export const createSharedRoutes: RdsAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/db-instances', async (c) => c.json({ instances: await listDbInstances(context) }));

  routes.get('/db-instances/:id', async (c) =>
    c.json({ instance: await getDbInstance(context, c.req.param('id')) }),
  );

  routes.get('/db-clusters', async (c) => c.json({ clusters: await listDbClusters(context) }));

  routes.get('/db-clusters/:id', async (c) =>
    c.json({ cluster: await getDbCluster(context, c.req.param('id')) }),
  );

  routes.get('/engine-versions', validate('query', engineVersionsQuerySchema), async (c) =>
    c.json({ versions: await listEngineVersions(context, c.req.valid('query').engine) }),
  );

  routes.get('/orderable-instance-classes', validate('query', orderableQuerySchema), async (c) => {
    const { engine, engineVersion } = c.req.valid('query');
    return c.json({
      instanceClasses: await listOrderableInstanceClasses(context, engine, engineVersion),
    });
  });

  routes.get('/tags', validate('query', tagsQuerySchema), async (c) =>
    c.json({ tags: await listTags(context, c.req.valid('query').resourceArn) }),
  );

  routes.put('/tags', validate('json', saveTagsSchema), async (c) => {
    const { resourceArn, ...change } = c.req.valid('json');
    await updateTags(context, resourceArn, change);
    return c.body(null, 204);
  });

  return routes;
};
