import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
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

// Bedrock's own rules (the console's "Valid characters are a-z, A-Z, 0-9, _ and -")
const RESOURCE_NAME_PATTERN = /^([0-9a-zA-Z][_-]?){1,100}$/;
const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 200;
const MAX_ROLE_ARN_LENGTH = 2048;
const ROLE_ARN_PATTERN = /^arn:aws(-[^:]+)?:iam::([0-9]{12})?:role\/.+$/;
const S3_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9](\/.*)?$/;
const MAX_TAG_COUNT = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;

const resourceName = z
  .string()
  .max(MAX_NAME_LENGTH)
  .regex(RESOURCE_NAME_PATTERN, 'Use letters, numbers, _ and - (not two in a row, not first)');

const description = z.string().max(MAX_DESCRIPTION_LENGTH).optional();

const roleArn = z
  .string()
  .max(MAX_ROLE_ARN_LENGTH)
  .regex(ROLE_ARN_PATTERN, 'Expected an IAM role ARN');

const tags = z
  .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
  .refine((value) => Object.keys(value).length <= MAX_TAG_COUNT, {
    message: `At most ${MAX_TAG_COUNT} tags`,
  });

const createKnowledgeBaseSchema = z.object({
  name: resourceName,
  description,
  roleArn,
  tags: tags.optional(),
});

const updateKnowledgeBaseSchema = z.object({ name: resourceName, description, roleArn });

const tagsSchema = z.object({ tags });

const createDataSourceSchema = z.object({
  name: resourceName,
  description,
  s3Uri: z.string().regex(S3_URI_PATTERN, 'Expected an S3 URI such as s3://bucket/prefix/'),
  dataDeletionPolicy: z.enum(['DELETE', 'RETAIN']).optional(),
});

const startIngestionJobSchema = z.object({ description });

/** Knowledge bases, their data sources and ingestion jobs (syncs). */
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

  routes.put('/knowledge-bases/:id/tags', validate('json', tagsSchema), async (c) => {
    await setKnowledgeBaseTags(context, c.req.param('id'), c.req.valid('json').tags);
    return c.body(null, 204);
  });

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

  return routes;
};
