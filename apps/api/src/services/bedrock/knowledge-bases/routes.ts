import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
import { saveTagsSchema, tagsSchema } from '../shared/bedrock-tags.js';
import { newCollectionArnSchema } from '../shared/collection-arn.js';
import { kmsKeyArnSchema } from '../shared/kms-key-arn.js';
import { retrievalSettingsSchema } from '../shared/retrieval-settings.js';
import { retrieveWithAgent } from './agentic-retrieval-service.js';
import { updateDataSource } from './data-source-update.js';
import { createDocumentRoutes } from './document-routes.js';
import { modelStepSchema } from './generation-settings.js';
import {
  bedrockModelArnSchema,
  chunkingSchema,
  loadedParsingSchema,
  parsingSchema,
} from './ingestion-settings.js';
import {
  createDataSource,
  createKnowledgeBase,
  deleteDataSource,
  deleteKnowledgeBase,
  getDataSource,
  getIngestionJob,
  getKnowledgeBase,
  getKnowledgeBaseTags,
  listDataSources,
  listIngestionJobs,
  listKnowledgeBases,
  setKnowledgeBaseTags,
  startIngestionJob,
  stopIngestionJob,
  updateKnowledgeBase,
} from './knowledge-bases-service.js';
import { generateResponse, retrieveChunks } from './retrieval-service.js';

// Bedrock's own rules (the console's "Valid characters are a-z, A-Z, 0-9, _ and -")
const RESOURCE_NAME_PATTERN = /^([0-9a-zA-Z][_-]?){1,100}$/;
const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 200;
const MAX_ROLE_ARN_LENGTH = 2048;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;
const MAX_VECTOR_DIMENSION = 4096;
const VECTOR_INDEX_ARN_PATTERN =
  /^arn:aws(-[^:]+)?:s3vectors:[a-z0-9-]+:[0-9]{12}:bucket\/[^/]+\/index\/[^/]+$/;
const MAX_OPENSEARCH_NAME_LENGTH = 2048;
const MAX_QUERY_LENGTH = 20_000;
/** Only a guard against a mistake: a model can answer with more text than a question may have. */
const MAX_ANSWER_LENGTH = 1_000_000;
/** The console tests up to 5 together. */
const MAX_KNOWLEDGE_BASES = 5;
const MAX_SESSION_ID_LENGTH = 100;
const S3_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9](\/.*)?$/;

const resourceName = z
  .string()
  .max(MAX_NAME_LENGTH)
  .regex(RESOURCE_NAME_PATTERN, 'Use letters, numbers, _ and - (not two in a row, not first)');

const description = z.string().max(MAX_DESCRIPTION_LENGTH).optional();

const roleArn = z
  .string()
  .max(MAX_ROLE_ARN_LENGTH)
  .regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN');

const s3Uri = z.string().regex(S3_URI_PATTERN, 'Expected an S3 URI such as s3://bucket/prefix/');

const newKnowledgeBase = {
  name: resourceName,
  description,
  roleArn,
  tags: tagsSchema.optional(),
  dataSourceS3Uri: s3Uri.optional(),
};
const vectorDimension = z.number().int().min(1).max(MAX_VECTOR_DIMENSION);

const openSearchName = z.string().trim().min(1).max(MAX_OPENSEARCH_NAME_LENGTH);

const vectorStoreSchema = z.discriminatedUnion('method', [
  z.object({
    method: z.literal('QUICK_CREATE'),
    dimension: vectorDimension,
    kmsKeyArn: kmsKeyArnSchema.optional(),
  }),
  z.object({
    method: z.literal('EXISTING'),
    indexArn: z.string().regex(VECTOR_INDEX_ARN_PATTERN, 'Expected the ARN of an S3 vector index'),
  }),
  z.object({
    method: z.literal('OPENSEARCH_SERVERLESS'),
    collectionArn: newCollectionArnSchema,
    indexName: openSearchName,
    vectorField: openSearchName,
    textField: openSearchName,
    metadataField: openSearchName,
  }),
]);

const createKnowledgeBaseSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('MANAGED'), ...newKnowledgeBase }),
  z.object({
    type: z.literal('VECTOR'),
    ...newKnowledgeBase,
    embeddingModelArn: bedrockModelArnSchema,
    embeddingDimensions: vectorDimension.optional(),
    vectorStore: vectorStoreSchema,
  }),
]);

/** A field that is left out stays as it is; an empty description removes it. */
const updateKnowledgeBaseSchema = z.object({ name: resourceName, description, roleArn }).partial();

const dataDeletionPolicy = z.enum(['DELETE', 'RETAIN']).optional();

const newDataSource = {
  name: resourceName,
  description,
  dataDeletionPolicy,
  chunking: chunkingSchema.optional(),
  parsing: parsingSchema.optional(),
  kmsKeyArn: kmsKeyArnSchema.optional(),
};

const createDataSourceSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('S3'),
    s3Uri,
    ...newDataSource,
  }),
  z.object({ type: z.literal('CUSTOM'), ...newDataSource }),
]);

/** A field that is left out stays as it is. `loaded` is as the GET route answers it. */
const updateDataSourceSchema = z.object({
  name: resourceName.optional(),
  description,
  s3Uri: s3Uri.optional(),
  dataDeletionPolicy,
  parsing: parsingSchema.nullable().optional(),
  kmsKeyArn: kmsKeyArnSchema.nullable().optional(),
  loaded: z
    .object({ s3Uri: z.string().nullable(), parsing: loadedParsingSchema.nullable() })
    .partial()
    .optional(),
});

const startIngestionJobSchema = z.object({ description });

const retrieveSchema = z.object({
  query: z.string().trim().min(1).max(MAX_QUERY_LENGTH),
  settings: retrievalSettingsSchema.optional(),
});

const generateResponseSchema = retrieveSchema.extend({
  modelArn: bedrockModelArnSchema,
  sessionId: z.string().min(1).max(MAX_SESSION_ID_LENGTH).optional(),
  generation: modelStepSchema.optional(),
  orchestration: modelStepSchema.optional(),
});

const agenticRetrievalSchema = z
  .object({
    messages: z
      .array(
        z.discriminatedUnion('role', [
          z.object({
            role: z.literal('user'),
            text: z.string().trim().min(1).max(MAX_QUERY_LENGTH),
          }),
          z.object({
            role: z.literal('assistant'),
            text: z.string().min(1).max(MAX_ANSWER_LENGTH),
          }),
        ]),
      )
      .min(1),
    knowledgeBases: z
      .array(z.object({ id: z.string().min(1), settings: retrievalSettingsSchema.optional() }))
      .min(1)
      .max(MAX_KNOWLEDGE_BASES),
    generatesResponse: z.boolean(),
    modelArn: bedrockModelArnSchema.optional(),
  })
  .refine(({ messages }) => messages.at(-1)?.role === 'user', {
    message: 'The last message must be a question of the user',
    path: ['messages'],
  });

/** Knowledge bases, their data sources, documents and ingestion jobs (syncs). */
export const createKnowledgeBasesRoutes: BedrockAreaRoutes = (context) => {
  const routes = new Hono();
  const dataSourcePath = '/knowledge-bases/:id/data-sources/:dataSourceId';

  routes.get('/knowledge-bases', async (c) =>
    c.json({ knowledgeBases: await listKnowledgeBases(context) }),
  );

  routes.post('/knowledge-bases', validate('json', createKnowledgeBaseSchema), async (c) => {
    const knowledgeBase = await createKnowledgeBase(context, c.req.valid('json'));
    return c.json({ knowledgeBase }, 201);
  });

  routes.get('/knowledge-bases/:id', async (c) =>
    c.json({ knowledgeBase: await getKnowledgeBase(context, c.req.param('id')) }),
  );

  routes.patch('/knowledge-bases/:id', validate('json', updateKnowledgeBaseSchema), async (c) =>
    c.json({
      knowledgeBase: await updateKnowledgeBase(context, c.req.param('id'), c.req.valid('json')),
    }),
  );

  routes.delete('/knowledge-bases/:id', async (c) => {
    await deleteKnowledgeBase(context, c.req.param('id'));
    return c.body(null, 204);
  });

  routes.get('/knowledge-bases/:id/tags', async (c) =>
    c.json({ tags: await getKnowledgeBaseTags(context, c.req.param('id')) }),
  );

  routes.put('/knowledge-bases/:id/tags', validate('json', saveTagsSchema), async (c) => {
    await setKnowledgeBaseTags(context, c.req.param('id'), c.req.valid('json'));
    return c.body(null, 204);
  });

  routes.post('/knowledge-bases/:id/retrieve', validate('json', retrieveSchema), async (c) =>
    c.json({ chunks: await retrieveChunks(context, c.req.param('id'), c.req.valid('json')) }),
  );

  routes.post(
    '/knowledge-bases/:id/retrieve-and-generate',
    validate('json', generateResponseSchema),
    async (c) =>
      c.json({
        response: await generateResponse(context, c.req.param('id'), c.req.valid('json')),
      }),
  );

  routes.post(
    '/knowledge-bases/agentic-retrieve',
    validate('json', agenticRetrievalSchema),
    async (c) => c.json({ answer: await retrieveWithAgent(context, c.req.valid('json')) }),
  );

  routes.get('/knowledge-bases/:id/data-sources', async (c) =>
    c.json({ dataSources: await listDataSources(context, c.req.param('id')) }),
  );

  routes.post(
    '/knowledge-bases/:id/data-sources',
    validate('json', createDataSourceSchema),
    async (c) => {
      const dataSource = await createDataSource(context, c.req.param('id'), c.req.valid('json'));
      return c.json({ dataSource }, 201);
    },
  );

  routes.get(dataSourcePath, async (c) =>
    c.json({
      dataSource: await getDataSource(context, c.req.param('id'), c.req.param('dataSourceId')),
    }),
  );

  routes.patch(dataSourcePath, validate('json', updateDataSourceSchema), async (c) =>
    c.json({
      dataSource: await updateDataSource(
        context,
        c.req.param('id'),
        c.req.param('dataSourceId'),
        c.req.valid('json'),
      ),
    }),
  );

  routes.delete(dataSourcePath, async (c) => {
    await deleteDataSource(context, c.req.param('id'), c.req.param('dataSourceId'));
    return c.body(null, 204);
  });

  routes.get(`${dataSourcePath}/ingestion-jobs`, async (c) =>
    c.json({
      ingestionJobs: await listIngestionJobs(
        context,
        c.req.param('id'),
        c.req.param('dataSourceId'),
      ),
    }),
  );

  routes.post(
    `${dataSourcePath}/ingestion-jobs`,
    validate('json', startIngestionJobSchema),
    async (c) => {
      const ingestionJob = await startIngestionJob(
        context,
        c.req.param('id'),
        c.req.param('dataSourceId'),
        c.req.valid('json').description,
      );
      return c.json({ ingestionJob }, 201);
    },
  );

  routes.get(`${dataSourcePath}/ingestion-jobs/:jobId`, async (c) =>
    c.json({
      ingestionJob: await getIngestionJob(
        context,
        c.req.param('id'),
        c.req.param('dataSourceId'),
        c.req.param('jobId'),
      ),
    }),
  );

  routes.post(`${dataSourcePath}/ingestion-jobs/:jobId/stop`, async (c) =>
    c.json({
      ingestionJob: await stopIngestionJob(
        context,
        c.req.param('id'),
        c.req.param('dataSourceId'),
        c.req.param('jobId'),
      ),
    }),
  );

  routes.route('/', createDocumentRoutes(context));

  return routes;
};
