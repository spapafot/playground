import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
import { saveTagsSchema } from '../shared/bedrock-tags.js';
import {
  createFlowAlias,
  deleteFlowAlias,
  listFlowAliases,
  updateFlowAlias,
} from './flow-aliases-service.js';
import { runFlow } from './flow-run-service.js';
import {
  createFlowAliasSchema,
  createFlowSchema,
  duplicateFlowSchema,
  flowVersionParamSchema,
  runFlowSchema,
  updateFlowAliasSchema,
  updateFlowSchema,
} from './flow-schemas.js';
import {
  createFlow,
  deleteFlow,
  deleteFlowVersion,
  duplicateFlow,
  getFlow,
  getFlowTags,
  getFlowVersion,
  listFlows,
  listFlowVersions,
  publishFlowVersion,
  setFlowTags,
  updateFlow,
} from './flows-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;

export const createFlowsRoutes: BedrockAreaRoutes = (context) => {
  const routes = new Hono();
  const versionParam = validate('param', flowVersionParamSchema);

  routes.get('/flows', async (c) => c.json({ flows: await listFlows(context) }));

  routes.post('/flows', validate('json', createFlowSchema), async (c) =>
    c.json({ flow: await createFlow(context, c.req.valid('json')) }, HTTP_CREATED),
  );

  routes.get('/flows/:id', async (c) =>
    c.json({ flow: await getFlow(context, c.req.param('id')) }),
  );

  routes.patch('/flows/:id', validate('json', updateFlowSchema), async (c) =>
    c.json({ flow: await updateFlow(context, c.req.param('id'), c.req.valid('json')) }),
  );

  routes.delete('/flows/:id', async (c) => {
    await deleteFlow(context, c.req.param('id'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.post('/flows/:id/duplicate', validate('json', duplicateFlowSchema), async (c) => {
    const flow = await duplicateFlow(context, c.req.param('id'), c.req.valid('json').name);
    return c.json({ flow }, HTTP_CREATED);
  });

  routes.post('/flows/:id/run', validate('json', runFlowSchema), async (c) =>
    c.json({ run: await runFlow(context, c.req.param('id'), c.req.valid('json').input) }),
  );

  routes.get('/flows/:id/versions', async (c) =>
    c.json({ versions: await listFlowVersions(context, c.req.param('id')) }),
  );

  routes.post('/flows/:id/versions', async (c) =>
    c.json({ version: await publishFlowVersion(context, c.req.param('id')) }, HTTP_CREATED),
  );

  routes.get('/flows/:id/versions/:version', versionParam, async (c) => {
    const { id, version } = c.req.valid('param');
    return c.json({ flow: await getFlowVersion(context, id, version) });
  });

  routes.delete('/flows/:id/versions/:version', versionParam, async (c) => {
    const { id, version } = c.req.valid('param');
    await deleteFlowVersion(context, id, version);
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/flows/:id/aliases', async (c) =>
    c.json({ aliases: await listFlowAliases(context, c.req.param('id')) }),
  );

  routes.post('/flows/:id/aliases', validate('json', createFlowAliasSchema), async (c) => {
    const alias = await createFlowAlias(context, c.req.param('id'), c.req.valid('json'));
    return c.json({ alias }, HTTP_CREATED);
  });

  routes.patch(
    '/flows/:id/aliases/:aliasId',
    validate('json', updateFlowAliasSchema),
    async (c) => {
      const { id, aliasId } = c.req.param();
      return c.json({ alias: await updateFlowAlias(context, id, aliasId, c.req.valid('json')) });
    },
  );

  routes.delete('/flows/:id/aliases/:aliasId', async (c) => {
    const { id, aliasId } = c.req.param();
    await deleteFlowAlias(context, id, aliasId);
    return c.body(null, HTTP_NO_CONTENT);
  });

  routes.get('/flows/:id/tags', async (c) =>
    c.json({ tags: await getFlowTags(context, c.req.param('id')) }),
  );

  routes.put('/flows/:id/tags', validate('json', saveTagsSchema), async (c) => {
    await setFlowTags(context, c.req.param('id'), c.req.valid('json'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  return routes;
};
