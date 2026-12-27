import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { AgentCoreAreaRoutes } from '../agentcore-context.js';
import {
  createBrowser,
  createBrowserProfile,
  deleteBrowser,
  deleteBrowserProfile,
  getBrowser,
  getCodeInterpreter,
  getBrowserProfile,
  listBrowserProfiles,
  listBrowsers,
} from './browsers-service.js';
import {
  createConfigurationBundle,
  deleteConfigurationBundle,
  getConfigurationBundle,
  getConfigurationBundleVersion,
  listConfigurationBundles,
  listConfigurationBundleVersions,
  updateConfigurationBundle,
} from './configuration-bundles-service.js';
import {
  createGateway,
  createGatewayTarget,
  deleteGateway,
  deleteGatewayTarget,
  getGateway,
  getGatewayTarget,
  listGateways,
  listGatewayTargets,
  synchronizeGatewayTarget,
  updateGateway,
} from './gateways-service.js';
import { updateGatewayTarget } from './gateway-target-update.js';
import {
  createBrowserProfileSchema,
  createBrowserSchema,
  createConfigurationBundleSchema,
  createGatewaySchema,
  createGatewayTargetSchema,
  synchronizeSchema,
  updateConfigurationBundleSchema,
  updateGatewaySchema,
  updateGatewayTargetSchema,
} from './tools-schemas.js';

const HTTP_CREATED = 201;

/**
 * Browsers, browser profiles, the built-in code interpreter, gateways with their targets, and
 * configuration bundles. Ids travel as one URL-encoded path segment; Hono decodes them.
 */
export const createToolsRoutes: AgentCoreAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/browsers', async (c) => c.json({ browsers: await listBrowsers(context) }));
  routes.post('/browsers', validate('json', createBrowserSchema), async (c) => {
    const browser = await createBrowser(context, c.req.valid('json'));
    return c.json({ browser }, HTTP_CREATED);
  });
  routes.get('/browsers/:id', async (c) =>
    c.json({ browser: await getBrowser(context, c.req.param('id')) }),
  );
  routes.delete('/browsers/:id', async (c) => {
    await deleteBrowser(context, c.req.param('id'));
    return c.body(null, 204);
  });

  routes.get('/browser-profiles', async (c) =>
    c.json({ browserProfiles: await listBrowserProfiles(context) }),
  );
  routes.post('/browser-profiles', validate('json', createBrowserProfileSchema), async (c) => {
    const browserProfile = await createBrowserProfile(context, c.req.valid('json'));
    return c.json({ browserProfile }, HTTP_CREATED);
  });
  routes.get('/browser-profiles/:id', async (c) =>
    c.json({ browserProfile: await getBrowserProfile(context, c.req.param('id')) }),
  );
  routes.delete('/browser-profiles/:id', async (c) => {
    await deleteBrowserProfile(context, c.req.param('id'));
    return c.body(null, 204);
  });

  routes.get('/code-interpreters/:id', async (c) =>
    c.json({ codeInterpreter: await getCodeInterpreter(context, c.req.param('id')) }),
  );

  routes.get('/gateways', async (c) => c.json({ gateways: await listGateways(context) }));
  routes.post('/gateways', validate('json', createGatewaySchema), async (c) => {
    const gateway = await createGateway(context, c.req.valid('json'));
    return c.json({ gateway }, HTTP_CREATED);
  });
  routes.get('/gateways/:id', async (c) =>
    c.json({ gateway: await getGateway(context, c.req.param('id')) }),
  );
  routes.patch('/gateways/:id', validate('json', updateGatewaySchema), async (c) =>
    c.json({ gateway: await updateGateway(context, c.req.param('id'), c.req.valid('json')) }),
  );
  routes.delete('/gateways/:id', async (c) => {
    await deleteGateway(context, c.req.param('id'));
    return c.body(null, 204);
  });

  routes.get('/gateways/:id/targets', async (c) =>
    c.json({ targets: await listGatewayTargets(context, c.req.param('id')) }),
  );
  routes.post('/gateways/:id/targets', validate('json', createGatewayTargetSchema), async (c) => {
    const target = await createGatewayTarget(context, c.req.param('id'), c.req.valid('json'));
    return c.json({ target }, HTTP_CREATED);
  });
  routes.get('/gateways/:id/targets/:targetId', async (c) =>
    c.json({
      target: await getGatewayTarget(context, c.req.param('id'), c.req.param('targetId')),
    }),
  );
  routes.patch(
    '/gateways/:id/targets/:targetId',
    validate('json', updateGatewayTargetSchema),
    async (c) => {
      const { id, targetId } = c.req.param();
      const target = await updateGatewayTarget(context, id, targetId, c.req.valid('json'));
      return c.json({ target });
    },
  );
  routes.delete('/gateways/:id/targets/:targetId', async (c) => {
    await deleteGatewayTarget(context, c.req.param('id'), c.req.param('targetId'));
    return c.body(null, 204);
  });
  routes.post('/gateways/:id/synchronize', validate('json', synchronizeSchema), async (c) =>
    c.json({
      target: await synchronizeGatewayTarget(
        context,
        c.req.param('id'),
        c.req.valid('json').targetId,
      ),
    }),
  );

  routes.get('/configuration-bundles', async (c) =>
    c.json({ configurationBundles: await listConfigurationBundles(context) }),
  );
  routes.post(
    '/configuration-bundles',
    validate('json', createConfigurationBundleSchema),
    async (c) => {
      const configurationBundle = await createConfigurationBundle(context, c.req.valid('json'));
      return c.json({ configurationBundle }, HTTP_CREATED);
    },
  );
  routes.get('/configuration-bundles/:id', async (c) =>
    c.json({ configurationBundle: await getConfigurationBundle(context, c.req.param('id')) }),
  );
  routes.patch(
    '/configuration-bundles/:id',
    validate('json', updateConfigurationBundleSchema),
    async (c) => {
      const input = c.req.valid('json');
      const configurationBundle = await updateConfigurationBundle(
        context,
        c.req.param('id'),
        input,
      );
      return c.json({ configurationBundle });
    },
  );
  routes.get('/configuration-bundles/:id/versions', async (c) =>
    c.json({ versions: await listConfigurationBundleVersions(context, c.req.param('id')) }),
  );
  routes.get('/configuration-bundles/:id/versions/:versionId', async (c) =>
    c.json({
      version: await getConfigurationBundleVersion(
        context,
        c.req.param('id'),
        c.req.param('versionId'),
      ),
    }),
  );
  routes.delete('/configuration-bundles/:id', async (c) => {
    await deleteConfigurationBundle(context, c.req.param('id'));
    return c.body(null, 204);
  });

  return routes;
};
