import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
import { tagsSchema } from '../shared/bedrock-tags.js';
import { kmsKeyArnSchema } from '../shared/kms-key-arn.js';
import { arnSchema, dataAutomationNameSchema } from './data-automation-schemas.js';
import {
  createLibrary,
  createVocabulary,
  deleteLibrary,
  deleteVocabulary,
  getLibrary,
  getVocabulary,
  listLibraries,
  updateLibraryDescription,
  updateVocabulary,
  VOCABULARY_LANGUAGES,
} from './libraries-service.js';
import { setProjectLibrary } from './projects-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const MAX_DESCRIPTION_LENGTH = 300;
const MAX_PHRASE_LENGTH = 256;
const S3_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9](\/.*)?$/;

const descriptionSchema = z.string().max(MAX_DESCRIPTION_LENGTH);
const s3UriSchema = z.string().regex(S3_URI_PATTERN, 'Enter an S3 URI such as s3://bucket/prefix/');

const createLibrarySchema = z.object({
  name: dataAutomationNameSchema,
  description: descriptionSchema.optional(),
  kmsKeyArn: kmsKeyArnSchema.optional(),
  tags: tagsSchema.optional(),
});

const updateLibrarySchema = z.object({ description: descriptionSchema });

const saveVocabularySchema = z.object({
  description: descriptionSchema.optional(),
  language: z.enum(VOCABULARY_LANGUAGES),
  phrases: z
    .array(
      z.object({
        text: z.string().min(1).max(MAX_PHRASE_LENGTH),
        displayAsText: z.string().max(MAX_PHRASE_LENGTH).optional(),
      }),
    )
    .min(1, 'Add at least one phrase'),
  outputUri: s3UriSchema,
});

const createVocabularySchema = saveVocabularySchema.extend({ id: dataAutomationNameSchema });

const updateVocabularySchema = saveVocabularySchema.extend({
  loaded: z
    .object({
      description: z.string().nullable(),
      language: z.string().nullable(),
      phrases: z.array(z.object({ text: z.string(), displayAsText: z.string().nullable() })),
    })
    .optional(),
});

const deleteVocabularySchema = z.object({ outputUri: s3UriSchema });

const projectLibrarySchema = z.object({
  libraryArn: arnSchema.nullable(),
  loaded: arnSchema.nullable().optional(),
});

/** Libraries of Data Automation, their custom vocabulary lists, and the library of a project. */
export const createLibraryRoutes: BedrockAreaRoutes = (context) => {
  const routes = new Hono();

  routes.get('/data-automation/libraries', async (c) =>
    c.json({ libraries: await listLibraries(context) }),
  );
  routes.post('/data-automation/libraries', validate('json', createLibrarySchema), async (c) =>
    c.json({ library: await createLibrary(context, c.req.valid('json')) }, HTTP_CREATED),
  );
  routes.get('/data-automation/libraries/:arn', async (c) =>
    c.json({ library: await getLibrary(context, c.req.param('arn')) }),
  );
  routes.put(
    '/data-automation/libraries/:arn',
    validate('json', updateLibrarySchema),
    async (c) => {
      const { description } = c.req.valid('json');
      return c.json({
        library: await updateLibraryDescription(context, c.req.param('arn'), description),
      });
    },
  );
  routes.delete('/data-automation/libraries/:arn', async (c) => {
    await deleteLibrary(context, c.req.param('arn'));
    return c.body(null, HTTP_NO_CONTENT);
  });

  // Each change of a list is an ingestion job, so the answers hold the job and not the list
  routes.post(
    '/data-automation/libraries/:arn/vocabularies',
    validate('json', createVocabularySchema),
    async (c) => {
      const job = await createVocabulary(context, c.req.param('arn'), c.req.valid('json'));
      return c.json({ job }, HTTP_CREATED);
    },
  );
  routes.get('/data-automation/libraries/:arn/vocabularies/:id', async (c) => {
    const { arn, id } = c.req.param();
    return c.json({ vocabulary: await getVocabulary(context, arn, id) });
  });
  routes.put(
    '/data-automation/libraries/:arn/vocabularies/:id',
    validate('json', updateVocabularySchema),
    async (c) => {
      const { arn, id } = c.req.param();
      return c.json({ job: await updateVocabulary(context, arn, id, c.req.valid('json')) });
    },
  );
  // Not a DELETE request: the job needs a place for its result, which is a body
  routes.post(
    '/data-automation/libraries/:arn/vocabularies/:id/delete',
    validate('json', deleteVocabularySchema),
    async (c) => {
      const { arn, id } = c.req.param();
      const { outputUri } = c.req.valid('json');
      return c.json({ job: await deleteVocabulary(context, arn, id, outputUri) });
    },
  );

  routes.put(
    '/data-automation/projects/:arn/library',
    validate('json', projectLibrarySchema),
    async (c) =>
      c.json({
        project: await setProjectLibrary(context, c.req.param('arn'), c.req.valid('json')),
      }),
  );

  return routes;
};
