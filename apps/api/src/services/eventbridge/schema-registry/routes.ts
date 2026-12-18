import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { EventBridgeAreaRoutes } from '../eventbridge-context.js';
import { isJsonObject, replaceTagsSchema, tagsSchema } from '../schemas.js';
import {
  CODE_BINDING_LANGUAGES,
  createRegistry,
  createSchema,
  deleteRegistry,
  deleteSchema,
  deleteSchemaVersion,
  discoverSchema,
  exportSchema,
  generateCodeBinding,
  getCodeBinding,
  getCodeBindingSource,
  getRegistry,
  getSchema,
  listRegistries,
  listSchemas,
  searchSchemas,
  SCHEMA_TYPES,
  setSchemaTags,
  updateRegistry,
  updateSchema,
} from './schema-registry-service.js';

const MAX_REGISTRY_NAME_LENGTH = 64;
// Registries and schemas take shorter descriptions than the rest of EventBridge
const MAX_SCHEMA_DESCRIPTION_LENGTH = 256;
const MAX_SCHEMA_NAME_LENGTH = 385;
// What a schema may hold: 100 KB of JSON
const MAX_CONTENT_LENGTH = 100_000;
const MAX_DISCOVERY_EVENT_LENGTH = 100_000;
const REGISTRY_NAME = /^[.\-_A-Za-z0-9]+$/;
const SCHEMA_NAME = /^[.\-_A-Za-z0-9@]+$/;
const ZIP_CONTENT_TYPE = 'application/zip';
const MAX_KEYWORDS_LENGTH = 1000;

const contentSchema = z
  .string()
  .min(1)
  .max(MAX_CONTENT_LENGTH)
  .refine(isJsonObject, 'The schema must be a JSON object');

const createRegistrySchema = z.object({
  name: z
    .string()
    .min(1)
    .max(MAX_REGISTRY_NAME_LENGTH)
    .regex(REGISTRY_NAME, 'Registry names use letters, numbers, ., - and _'),
  description: z.string().max(MAX_SCHEMA_DESCRIPTION_LENGTH).optional(),
  tags: tagsSchema.optional(),
});

const updateRegistrySchema = z.object({
  description: z.string().max(MAX_SCHEMA_DESCRIPTION_LENGTH).optional(),
});

const createSchemaSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(MAX_SCHEMA_NAME_LENGTH)
    .regex(SCHEMA_NAME, 'Schema names use letters, numbers, ., -, _ and @'),
  type: z.enum(SCHEMA_TYPES),
  content: contentSchema,
  description: z.string().max(MAX_SCHEMA_DESCRIPTION_LENGTH).optional(),
});

const listSchemasQuerySchema = z.object({
  keywords: z.string().max(MAX_KEYWORDS_LENGTH).optional(),
});

const updateSchemaSchema = z
  .object({
    description: z.string().max(MAX_SCHEMA_DESCRIPTION_LENGTH).optional(),
    type: z.enum(SCHEMA_TYPES).optional(),
    content: contentSchema.optional(),
  })
  .refine(
    (input) => input.content === undefined || input.type !== undefined,
    'A new version needs its type',
  );

const discoverSchemaSchema = z.object({
  event: z
    .string()
    .min(1)
    .max(MAX_DISCOVERY_EVENT_LENGTH)
    .refine(isJsonObject, 'The event must be a JSON object'),
  type: z.enum(SCHEMA_TYPES),
});

const versionQuerySchema = z.object({ version: z.string().min(1).optional() });
const codeBindingSchema = z.object({
  language: z.enum(CODE_BINDING_LANGUAGES),
  version: z.string().min(1).optional(),
});
const languageParamSchema = z.object({
  registry: z.string(),
  schema: z.string(),
  language: z.enum(CODE_BINDING_LANGUAGES),
});

const SCHEMA_PATH = '/schema-registries/:registry/schemas/:schema';

export const createSchemaRegistryRoutes: EventBridgeAreaRoutes = (eventbridge) =>
  new Hono()
    .get('/schema-registries', async (context) =>
      context.json({ registries: await listRegistries(eventbridge) }),
    )
    .post('/schema-registries', validate('json', createRegistrySchema), async (context) => {
      const arn = await createRegistry(eventbridge, context.req.valid('json'));
      return context.json({ arn }, 201);
    })
    .get('/schema-registries/:registry', async (context) =>
      context.json({ registry: await getRegistry(eventbridge, context.req.param('registry')) }),
    )
    .put(
      '/schema-registries/:registry',
      validate('json', updateRegistrySchema),
      async (context) => {
        const { description } = context.req.valid('json');
        await updateRegistry(eventbridge, context.req.param('registry'), description);
        return context.body(null, 204);
      },
    )
    .put(
      '/schema-registries/:registry/tags',
      validate('json', replaceTagsSchema),
      async (context) => {
        const registry = await getRegistry(eventbridge, context.req.param('registry'));
        await setSchemaTags(eventbridge, registry.arn, context.req.valid('json').tags);
        return context.body(null, 204);
      },
    )
    .delete('/schema-registries/:registry', async (context) => {
      await deleteRegistry(eventbridge, context.req.param('registry'));
      return context.body(null, 204);
    })
    .get(
      '/schema-registries/:registry/schemas',
      validate('query', listSchemasQuerySchema),
      async (context) => {
        const registry = context.req.param('registry');
        const keywords = context.req.valid('query').keywords?.trim();
        const schemas = keywords
          ? await searchSchemas(eventbridge, registry, keywords)
          : await listSchemas(eventbridge, registry);
        return context.json({ schemas });
      },
    )
    .post(
      '/schema-registries/:registry/schemas',
      validate('json', createSchemaSchema),
      async (context) => {
        const input = context.req.valid('json');
        const version = await createSchema(eventbridge, context.req.param('registry'), input);
        return context.json({ version }, 201);
      },
    )
    .post('/schema-discovery', validate('json', discoverSchemaSchema), async (context) => {
      const { event, type } = context.req.valid('json');
      return context.json({ content: await discoverSchema(eventbridge, event, type) });
    })
    .get(SCHEMA_PATH, validate('query', versionQuerySchema), async (context) => {
      const { registry, schema } = context.req.param();
      const { version } = context.req.valid('query');
      return context.json({ schema: await getSchema(eventbridge, registry, schema, version) });
    })
    .put(SCHEMA_PATH, validate('json', updateSchemaSchema), async (context) => {
      const { registry, schema } = context.req.param();
      const version = await updateSchema(eventbridge, registry, schema, context.req.valid('json'));
      return context.json({ version });
    })
    .delete(SCHEMA_PATH, async (context) => {
      const { registry, schema } = context.req.param();
      await deleteSchema(eventbridge, registry, schema);
      return context.body(null, 204);
    })
    .delete(`${SCHEMA_PATH}/versions/:version`, async (context) => {
      const { registry, schema, version } = context.req.param();
      await deleteSchemaVersion(eventbridge, registry, schema, version);
      return context.body(null, 204);
    })
    .put(`${SCHEMA_PATH}/tags`, validate('json', replaceTagsSchema), async (context) => {
      const { registry, schema } = context.req.param();
      const detail = await getSchema(eventbridge, registry, schema, undefined);
      if (detail.arn) await setSchemaTags(eventbridge, detail.arn, context.req.valid('json').tags);
      return context.body(null, 204);
    })
    .get(`${SCHEMA_PATH}/export`, validate('query', versionQuerySchema), async (context) => {
      const { registry, schema } = context.req.param();
      const { version } = context.req.valid('query');
      return context.json({ content: await exportSchema(eventbridge, registry, schema, version) });
    })
    .post(`${SCHEMA_PATH}/code-bindings`, validate('json', codeBindingSchema), async (context) => {
      const { registry, schema } = context.req.param();
      const { language, version } = context.req.valid('json');
      const codeBinding = await generateCodeBinding(eventbridge, {
        registryName: registry,
        schemaName: schema,
        language,
        version,
      });
      return context.json({ codeBinding }, 201);
    })
    .get(
      `${SCHEMA_PATH}/code-bindings/:language`,
      validate('param', languageParamSchema),
      validate('query', versionQuerySchema),
      async (context) => {
        const { registry, schema, language } = context.req.valid('param');
        const { version } = context.req.valid('query');
        const codeBinding = await getCodeBinding(eventbridge, {
          registryName: registry,
          schemaName: schema,
          language,
          version,
        });
        return context.json({ codeBinding });
      },
    )
    .get(
      `${SCHEMA_PATH}/code-bindings/:language/source`,
      validate('param', languageParamSchema),
      validate('query', versionQuerySchema),
      async (context) => {
        const { registry, schema, language } = context.req.valid('param');
        const { version } = context.req.valid('query');
        const source = await getCodeBindingSource(eventbridge, {
          registryName: registry,
          schemaName: schema,
          language,
          version,
        });
        const fileName = `${schema}-${language}.zip`;
        return context.body(new Uint8Array(source), 200, {
          'Content-Type': ZIP_CONTENT_TYPE,
          'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
          'X-Content-Type-Options': 'nosniff',
        });
      },
    );
