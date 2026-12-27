import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { BedrockAreaRoutes } from '../bedrock-context.js';
import { addDocuments, deleteDocuments, listDocuments } from './documents-service.js';

const HTTP_CREATED = 201;
const MAX_ID_LENGTH = 2048;
/** The console takes up to 10 documents at a time, the API of Bedrock 25. */
const MAX_NEW_DOCUMENTS = 10;
const MIME_TYPE_PATTERN = /^[a-z]{1,20}\/.{1,200}$/;
const S3_FILE_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]\/.{1,1024}$/;

const idSchema = z.string().min(1).max(MAX_ID_LENGTH);

const newDocumentSchema = z.discriminatedUnion('source', [
  z.object({ source: z.literal('TEXT'), id: idSchema, text: z.string().min(1) }),
  z.object({
    source: z.literal('FILE'),
    id: idSchema,
    mimeType: z.string().regex(MIME_TYPE_PATTERN, 'Expected a media type such as text/html'),
    contentBase64: z.base64().min(1),
  }),
  z.object({
    source: z.literal('S3'),
    id: idSchema.optional(),
    s3Uri: z
      .string()
      .regex(S3_FILE_URI_PATTERN, 'Expected the S3 URI of a file, such as s3://bucket/file.txt'),
  }),
]);

const addDocumentsSchema = z.object({
  documents: z.array(newDocumentSchema).min(1).max(MAX_NEW_DOCUMENTS),
});

const deleteDocumentsSchema = z.object({
  dataSourceType: z.enum(['CUSTOM', 'S3']),
  ids: z.array(idSchema).min(1),
});

/** The documents of a data source whose knowledge base has a vector store. */
export const createDocumentRoutes: BedrockAreaRoutes = (context) => {
  const routes = new Hono();
  const documentsPath = '/knowledge-bases/:id/data-sources/:dataSourceId/documents';

  routes.get(documentsPath, async (c) => {
    const { id: knowledgeBaseId, dataSourceId } = c.req.param();
    return c.json({ documents: await listDocuments(context, { knowledgeBaseId, dataSourceId }) });
  });

  routes.post(documentsPath, validate('json', addDocumentsSchema), async (c) => {
    const { id: knowledgeBaseId, dataSourceId } = c.req.param();
    const { documents } = c.req.valid('json');
    return c.json(
      { documents: await addDocuments(context, { knowledgeBaseId, dataSourceId }, documents) },
      HTTP_CREATED,
    );
  });

  // The ID of a document can be long and hold any character, so the IDs are in the body
  routes.post(`${documentsPath}/delete`, validate('json', deleteDocumentsSchema), async (c) => {
    const { id: knowledgeBaseId, dataSourceId } = c.req.param();
    await deleteDocuments(context, { knowledgeBaseId, dataSourceId }, c.req.valid('json'));
    return c.body(null, 204);
  });

  return routes;
};
