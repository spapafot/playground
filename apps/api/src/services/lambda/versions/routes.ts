import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { deleteFunction } from '../functions/functions-service.js';
import { MAX_DESCRIPTION_LENGTH } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';
import { createAlias, deleteAlias, getAlias, listAliases, updateAlias } from './aliases-service.js';
import { listVersions, publishVersion } from './versions-service.js';

const MAX_ALIAS_NAME_LENGTH = 128;
const ALIAS_NAME_PATTERN = /^(?!\d+$)[a-zA-Z0-9_-]+$/;
const VERSION_PATTERN = /^(\$LATEST|\d+)$/;
const PUBLISHED_VERSION_PATTERN = /^\d+$/;
const MAX_WEIGHT_PERCENT = 100;

const publishVersionSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
});

const aliasFieldsSchema = z.object({
  functionVersion: z.string().regex(VERSION_PATTERN, 'Choose $LATEST or a version number'),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  additionalVersion: z
    .object({
      version: z.string().regex(PUBLISHED_VERSION_PATTERN, 'Choose a published version'),
      weight: z.number().min(0).max(MAX_WEIGHT_PERCENT),
    })
    .optional(),
});

/** Only what changes; an additional version of null takes the second version off the alias. */
const updateAliasSchema = aliasFieldsSchema.partial().extend({
  additionalVersion: aliasFieldsSchema.shape.additionalVersion.nullable(),
  loaded: z.object({ additionalVersionWeights: z.record(z.string(), z.number()) }).optional(),
});

const createAliasSchema = aliasFieldsSchema.extend({
  name: z
    .string()
    .min(1)
    .max(MAX_ALIAS_NAME_LENGTH)
    .regex(ALIAS_NAME_PATTERN, 'Alias names use letters, numbers, - and _ and are not only digits'),
});

/** Published versions and aliases (/functions/:name/versions and /aliases). */
export function createVersionsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/versions', async (c) =>
    c.json({ versions: await listVersions(context, c.req.param('name')) }),
  );

  routes.post('/functions/:name/versions', validate('json', publishVersionSchema), async (c) => {
    const { description } = c.req.valid('json');
    const version = await publishVersion(context, c.req.param('name'), description);
    return c.json({ version }, 201);
  });

  routes.delete('/functions/:name/versions/:version', async (c) => {
    const version = c.req.param('version');
    if (!PUBLISHED_VERSION_PATTERN.test(version)) {
      const message = 'version: only published versions can be deleted';
      return c.json({ error: { code: 'VALIDATION_ERROR', message } }, 400);
    }
    await deleteFunction(context, c.req.param('name'), version);
    return c.body(null, 204);
  });

  routes.get('/functions/:name/aliases', async (c) =>
    c.json({ aliases: await listAliases(context, c.req.param('name')) }),
  );

  routes.post('/functions/:name/aliases', validate('json', createAliasSchema), async (c) => {
    const alias = await createAlias(context, c.req.param('name'), c.req.valid('json'));
    return c.json({ alias }, 201);
  });

  routes.get('/functions/:name/aliases/:alias', async (c) =>
    c.json({ alias: await getAlias(context, c.req.param('name'), c.req.param('alias')) }),
  );

  routes.patch(
    '/functions/:name/aliases/:alias',
    validate('json', updateAliasSchema),
    async (c) => {
      const { name, alias } = c.req.param();
      return c.json({ alias: await updateAlias(context, name, alias, c.req.valid('json')) });
    },
  );

  routes.delete('/functions/:name/aliases/:alias', async (c) => {
    await deleteAlias(context, c.req.param('name'), c.req.param('alias'));
    return c.body(null, 204);
  });

  return routes;
}
