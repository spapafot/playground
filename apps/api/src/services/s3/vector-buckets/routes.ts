import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { encryptionSchema } from '../shared/encryption.js';
import { policyBodySchema, tagMapSchema, tagsBodySchema } from '../shared/s3-area-common.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import {
  createVectorBucket,
  deleteVectorBucket,
  deleteVectorBucketPolicy,
  getVectorBucket,
  listVectorBuckets,
  putVectorBucketPolicy,
  setVectorBucketTags,
} from './vector-buckets-service.js';
import {
  createVectorIndex,
  deleteVectorIndex,
  getVectorIndex,
  listVectorIndexes,
  setVectorIndexTags,
  type VectorIndexId,
} from './vector-indexes-service.js';
import {
  deleteVectors,
  getVector,
  listVectors,
  putVector,
  queryVectors,
} from './vectors-service.js';
import {
  addTextSearchField,
  metadataKeySchema,
  removeTextSearchField,
  TEXT_SEARCH_LANGUAGES,
  textSearchFieldsSchema,
} from './text-search-fields.js';
import { serverAccessLoggingBodySchema } from '../shared/server-access-logging.js';
import { putVectorBucketLogging } from './vector-bucket-logging.js';

const BUCKET_PATH = '/vector-buckets/:bucket';
const INDEX_PATH = `${BUCKET_PATH}/indexes/:index`;
const MAX_DIMENSION = 4096;
const MAX_TOP_K = 10_000;
const MAX_PAGE_SIZE = 1000;
const DEFAULT_PAGE_SIZE = 100;
const MAX_DELETE_COUNT = 500;
const MAX_KEY_LENGTH = 1024;

const createBucketSchema = z.object({
  name: z
    .string()
    .regex(
      /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/,
      'Use 3 to 63 lowercase letters, numbers and hyphens',
    ),
  encryption: encryptionSchema.optional(),
  tags: tagMapSchema.optional(),
});

const createIndexSchema = z.object({
  name: z
    .string()
    .regex(
      /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/,
      'Use 3 to 63 lowercase letters, numbers, hyphens and dots',
    ),
  dimension: z.number().int().min(1).max(MAX_DIMENSION),
  distanceMetric: z.enum(['cosine', 'euclidean']),
  nonFilterableMetadataKeys: z.array(z.string().min(1)).optional(),
  textSearchFields: textSearchFieldsSchema.optional(),
  encryption: encryptionSchema.optional(),
  tags: tagMapSchema.optional(),
});

const vectorKeySchema = z.string().min(1).max(MAX_KEY_LENGTH);
const vectorDataSchema = z.array(z.number()).min(1).max(MAX_DIMENSION);
const jsonObjectSchema = z.record(z.string(), z.unknown());

const listVectorsSchema = z.object({
  maxResults: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  nextToken: z.string().min(1).optional(),
});

const putVectorSchema = z.object({
  key: vectorKeySchema,
  data: vectorDataSchema,
  metadata: jsonObjectSchema.optional(),
});

const querySchema = z
  .object({
    vector: vectorDataSchema.optional(),
    vectorKey: vectorKeySchema.optional(),
    text: z.object({ text: z.string().min(1), metadataKey: metadataKeySchema }).optional(),
    topK: z.number().int().min(1).max(MAX_TOP_K),
    filter: jsonObjectSchema.optional(),
  })
  .refine(({ vector, vectorKey }) => vector === undefined || vectorKey === undefined, {
    message: 'Send vector or vectorKey, not both',
  })
  .refine(
    ({ vector, vectorKey, text }) =>
      vector !== undefined || vectorKey !== undefined || text !== undefined,
    { message: 'Send a vector, a vectorKey or a text' },
  );

function readIndexId(c: Context<object, typeof INDEX_PATH>): VectorIndexId {
  return { vectorBucketName: c.req.param('bucket'), indexName: c.req.param('index') };
}

const createBucketRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get('/vector-buckets', async (c) => c.json({ buckets: await listVectorBuckets(context) }))
    .post('/vector-buckets', validate('json', createBucketSchema), async (c) =>
      c.json({ bucket: await createVectorBucket(context, c.req.valid('json')) }, 201),
    )
    .get(BUCKET_PATH, async (c) =>
      c.json({ bucket: await getVectorBucket(context, c.req.param('bucket')) }),
    )
    .delete(BUCKET_PATH, async (c) => {
      await deleteVectorBucket(context, c.req.param('bucket'));
      return c.body(null, 204);
    })
    .put(`${BUCKET_PATH}/policy`, validate('json', policyBodySchema), async (c) => {
      const { policy, loaded } = c.req.valid('json');
      await putVectorBucketPolicy(context, c.req.param('bucket'), policy, loaded);
      return c.body(null, 204);
    })
    .delete(`${BUCKET_PATH}/policy`, async (c) => {
      await deleteVectorBucketPolicy(context, c.req.param('bucket'));
      return c.body(null, 204);
    })
    .put(`${BUCKET_PATH}/tags`, validate('json', tagsBodySchema), async (c) => {
      await setVectorBucketTags(context, c.req.param('bucket'), c.req.valid('json').tags);
      return c.body(null, 204);
    })
    .put(`${BUCKET_PATH}/logging`, validate('json', serverAccessLoggingBodySchema), async (c) => {
      const { logging, loaded } = c.req.valid('json');
      await putVectorBucketLogging(context, c.req.param('bucket'), logging, loaded);
      return c.body(null, 204);
    });

const createIndexRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get(`${BUCKET_PATH}/indexes`, async (c) =>
      c.json({ indexes: await listVectorIndexes(context, c.req.param('bucket')) }),
    )
    .post(`${BUCKET_PATH}/indexes`, validate('json', createIndexSchema), async (c) =>
      c.json(
        { index: await createVectorIndex(context, c.req.param('bucket'), c.req.valid('json')) },
        201,
      ),
    )
    .get(INDEX_PATH, async (c) => c.json({ index: await getVectorIndex(context, readIndexId(c)) }))
    .delete(INDEX_PATH, async (c) => {
      await deleteVectorIndex(context, readIndexId(c));
      return c.body(null, 204);
    })
    .put(`${INDEX_PATH}/tags`, validate('json', tagsBodySchema), async (c) => {
      await setVectorIndexTags(context, readIndexId(c), c.req.valid('json').tags);
      return c.body(null, 204);
    })
    .put(
      `${INDEX_PATH}/text-search-fields/:key`,
      validate('json', z.object({ language: z.enum(TEXT_SEARCH_LANGUAGES).nullable() })),
      async (c) => {
        const field = { metadataKey: c.req.param('key'), language: c.req.valid('json').language };
        await addTextSearchField(context, readIndexId(c), field);
        return c.body(null, 204);
      },
    )
    .delete(`${INDEX_PATH}/text-search-fields/:key`, async (c) => {
      await removeTextSearchField(context, readIndexId(c), c.req.param('key'));
      return c.body(null, 204);
    });

const createVectorRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get(`${INDEX_PATH}/vectors`, validate('query', listVectorsSchema), async (c) => {
      const { maxResults, nextToken } = c.req.valid('query');
      return c.json(await listVectors(context, readIndexId(c), maxResults, nextToken));
    })
    .get(`${INDEX_PATH}/vector`, validate('query', z.object({ key: vectorKeySchema })), async (c) =>
      c.json({ vector: await getVector(context, readIndexId(c), c.req.valid('query').key) }),
    )
    .put(`${INDEX_PATH}/vector`, validate('json', putVectorSchema), async (c) => {
      await putVector(context, readIndexId(c), c.req.valid('json'));
      return c.body(null, 204);
    })
    .delete(
      `${INDEX_PATH}/vectors`,
      validate('json', z.object({ keys: z.array(vectorKeySchema).min(1).max(MAX_DELETE_COUNT) })),
      async (c) => {
        await deleteVectors(context, readIndexId(c), c.req.valid('json').keys);
        return c.body(null, 204);
      },
    )
    .post(`${INDEX_PATH}/query`, validate('json', querySchema), async (c) =>
      c.json({ matches: await queryVectors(context, readIndexId(c), c.req.valid('json')) }),
    );

export const createVectorBucketsRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .route('/', createBucketRoutes(context))
    .route('/', createIndexRoutes(context))
    .route('/', createVectorRoutes(context));
