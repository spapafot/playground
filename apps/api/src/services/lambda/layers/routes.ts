import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { packageSourceSchema } from '../code/package-source.js';
import { zipResponse } from '../code/zip-response.js';
import { runtimeSchema } from '../functions/function-settings.js';
import {
  getConfiguration,
  MAX_DESCRIPTION_LENGTH,
  qualifierQuerySchema,
} from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  deleteLayerVersion,
  describeFunctionLayers,
  downloadLayerVersion,
  getLayerVersion,
  listLayers,
  listLayerVersions,
  publishLayerVersion,
} from './layers-service.js';

const MAX_LAYER_NAME_LENGTH = 140;
const MAX_LICENSE_LENGTH = 512;
const MAX_COMPATIBLE_RUNTIMES = 15;

const publishSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).default(''),
  licenseInfo: z.string().max(MAX_LICENSE_LENGTH).default(''),
  compatibleRuntimes: z.array(runtimeSchema).max(MAX_COMPATIBLE_RUNTIMES).default([]),
  compatibleArchitectures: z.array(z.enum(['x86_64', 'arm64'])).default([]),
  content: packageSourceSchema,
});
const versionParamSchema = z.object({
  layer: z.string().min(1),
  version: z.coerce.number().int().positive(),
});
const createLayerSchema = publishSchema.extend({
  layerName: z
    .string()
    .min(1)
    .max(MAX_LAYER_NAME_LENGTH)
    .regex(/^[A-Za-z0-9_-]+$/, 'Layer names use letters, numbers, hyphens and underscores'),
});

/** Layers, their versions, and the layers of one function. */
export function createLayersRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/layers', async (c) => c.json({ layers: await listLayers(context) }));

  routes.post('/layers', validate('json', createLayerSchema), async (c) =>
    c.json({ layerVersion: await publishLayerVersion(context, c.req.valid('json')) }, 201),
  );

  routes.get('/layers/:layer/versions', async (c) =>
    c.json({ layerVersions: await listLayerVersions(context, c.req.param('layer')) }),
  );

  routes.post('/layers/:layer/versions', validate('json', publishSchema), async (c) =>
    c.json(
      {
        layerVersion: await publishLayerVersion(context, {
          ...c.req.valid('json'),
          layerName: c.req.param('layer'),
        }),
      },
      201,
    ),
  );

  routes.get(
    '/layers/:layer/versions/:version',
    validate('param', versionParamSchema),
    async (c) => {
      const { layer, version } = c.req.valid('param');
      return c.json({ layerVersion: await getLayerVersion(context, layer, version) });
    },
  );

  routes.get(
    '/layers/:layer/versions/:version/package',
    validate('param', versionParamSchema),
    async (c) => {
      const { layer, version } = c.req.valid('param');
      return zipResponse(
        await downloadLayerVersion(context, layer, version),
        `${layer}-${version}`,
      );
    },
  );

  routes.delete(
    '/layers/:layer/versions/:version',
    validate('param', versionParamSchema),
    async (c) => {
      const { layer, version } = c.req.valid('param');
      await deleteLayerVersion(context, layer, version);
      return c.body(null, 204);
    },
  );

  routes.get('/functions/:name/layers', validate('query', qualifierQuerySchema), async (c) => {
    const { qualifier } = c.req.valid('query');
    const { Layers: layers = [] } = await getConfiguration(context, c.req.param('name'), qualifier);
    return c.json({
      layers: await describeFunctionLayers(
        context,
        layers.map(({ Arn: arn = '' }) => arn),
      ),
    });
  });

  return routes;
}
