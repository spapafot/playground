import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { encryptionBodySchema, encryptionSchema } from '../shared/encryption.js';
import { policyBodySchema, tagMapSchema, tagsBodySchema } from '../shared/s3-area-common.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import { createTableSettingsRoutes } from './settings-routes.js';
import { createNamespace, deleteNamespace, listNamespaces } from './namespaces-service.js';
import {
  createTableBucket,
  deleteTableBucket,
  deleteTableBucketPolicy,
  getTableBucket,
  listTableBuckets,
  putTableBucketPolicy,
  setTableBucketEncryption,
  setTableBucketFileRemoval,
  setTableTags,
  tableBucketArn,
} from './table-buckets-service.js';
import {
  createTable,
  deleteTable,
  deleteTablePolicy,
  getTable,
  listTables,
  putTablePolicy,
  renameTable,
  setTableCompaction,
  setTableSnapshots,
  setTagsOfTable,
  type TableId,
} from './tables-service.js';

const BUCKET_PATH = '/table-buckets/:bucket';
const TABLE_PATH = `${BUCKET_PATH}/tables/:namespace/:table`;
const MIN_FILE_SIZE_MB = 64;
const MAX_FILE_SIZE_MB = 512;
const MAX_NAME_LENGTH = 255;

const positiveInteger = z.number().int().positive();
/** For the settings as a page last read them: null where S3 Tables reports none. */
const loadedNumber = z.number().nullable();

const createTableBucketSchema = z.object({
  name: z
    .string()
    .regex(
      /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/,
      'Use 3 to 63 lowercase letters, numbers and hyphens',
    ),
  encryption: encryptionSchema.optional(),
  storageClass: z.enum(['STANDARD', 'INTELLIGENT_TIERING']).optional(),
  tags: tagMapSchema.optional(),
});

const fileRemovalSchema = z.object({
  isEnabled: z.boolean(),
  unreferencedDays: positiveInteger,
  nonCurrentDays: positiveInteger,
  loaded: z
    .object({
      isEnabled: z.boolean(),
      unreferencedDays: loadedNumber,
      nonCurrentDays: loadedNumber,
    })
    .optional(),
});

/** Namespaces and tables follow the same rule. */
const identifierSchema = z
  .string()
  .max(MAX_NAME_LENGTH)
  .regex(/^[a-z0-9][a-z0-9_]*$/, 'Use lowercase letters, numbers and underscores');

const createTableSchema = z.object({
  name: identifierSchema,
  namespace: identifierSchema,
  columns: z
    .array(z.object({ name: z.string().min(1), type: z.string().min(1), isRequired: z.boolean() }))
    .optional(),
  encryption: encryptionSchema.optional(),
  tags: tagMapSchema.optional(),
});

const compactionSchema = z.object({
  isEnabled: z.boolean(),
  targetFileSizeMB: z.number().int().min(MIN_FILE_SIZE_MB).max(MAX_FILE_SIZE_MB),
  strategy: z.enum(['auto', 'binpack', 'sort', 'z-order']),
  loaded: z
    .object({
      isEnabled: z.boolean(),
      targetFileSizeMB: loadedNumber,
      strategy: z.string().nullable(),
    })
    .optional(),
});

const snapshotSchema = z.object({
  isEnabled: z.boolean(),
  minSnapshotsToKeep: positiveInteger,
  maxSnapshotAgeHours: positiveInteger,
  loaded: z
    .object({
      isEnabled: z.boolean(),
      minSnapshotsToKeep: loadedNumber,
      maxSnapshotAgeHours: loadedNumber,
    })
    .optional(),
});

function readTableId(c: Context<object, typeof TABLE_PATH>): TableId {
  return {
    bucketName: c.req.param('bucket'),
    namespace: c.req.param('namespace'),
    name: c.req.param('table'),
  };
}

const createBucketRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get('/table-buckets', async (c) => c.json({ buckets: await listTableBuckets(context) }))
    .post('/table-buckets', validate('json', createTableBucketSchema), async (c) =>
      c.json({ bucket: await createTableBucket(context, c.req.valid('json')) }, 201),
    )
    .get(BUCKET_PATH, async (c) =>
      c.json({ bucket: await getTableBucket(context, c.req.param('bucket')) }),
    )
    .delete(BUCKET_PATH, async (c) => {
      await deleteTableBucket(context, c.req.param('bucket'));
      return c.body(null, 204);
    })
    .put(`${BUCKET_PATH}/encryption`, validate('json', encryptionBodySchema), async (c) => {
      const { loaded, ...encryption } = c.req.valid('json');
      await setTableBucketEncryption(context, c.req.param('bucket'), encryption, loaded);
      return c.body(null, 204);
    })
    .put(`${BUCKET_PATH}/file-removal`, validate('json', fileRemovalSchema), async (c) => {
      const { loaded, ...input } = c.req.valid('json');
      await setTableBucketFileRemoval(context, c.req.param('bucket'), input, loaded);
      return c.body(null, 204);
    })
    .put(`${BUCKET_PATH}/policy`, validate('json', policyBodySchema), async (c) => {
      const { policy, loaded } = c.req.valid('json');
      await putTableBucketPolicy(context, c.req.param('bucket'), policy, loaded);
      return c.body(null, 204);
    })
    .delete(`${BUCKET_PATH}/policy`, async (c) => {
      await deleteTableBucketPolicy(context, c.req.param('bucket'));
      return c.body(null, 204);
    })
    .put(`${BUCKET_PATH}/tags`, validate('json', tagsBodySchema), async (c) => {
      const arn = await tableBucketArn(context, c.req.param('bucket'));
      await setTableTags(context, arn, c.req.valid('json').tags);
      return c.body(null, 204);
    })
    .get(`${BUCKET_PATH}/namespaces`, async (c) =>
      c.json({ namespaces: await listNamespaces(context, c.req.param('bucket')) }),
    )
    .post(
      `${BUCKET_PATH}/namespaces`,
      validate('json', z.object({ name: identifierSchema })),
      async (c) => {
        const { name } = c.req.valid('json');
        await createNamespace(context, c.req.param('bucket'), name);
        return c.json({ namespace: { name } }, 201);
      },
    )
    .delete(`${BUCKET_PATH}/namespaces/:namespace`, async (c) => {
      await deleteNamespace(context, c.req.param('bucket'), c.req.param('namespace'));
      return c.body(null, 204);
    });

const createTableRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get(`${BUCKET_PATH}/tables`, async (c) =>
      c.json({ tables: await listTables(context, c.req.param('bucket')) }),
    )
    .post(`${BUCKET_PATH}/tables`, validate('json', createTableSchema), async (c) =>
      c.json(
        { table: await createTable(context, c.req.param('bucket'), c.req.valid('json')) },
        201,
      ),
    )
    .get(TABLE_PATH, async (c) => c.json({ table: await getTable(context, readTableId(c)) }))
    .delete(TABLE_PATH, async (c) => {
      await deleteTable(context, readTableId(c));
      return c.body(null, 204);
    })
    .put(
      `${TABLE_PATH}/name`,
      validate('json', z.object({ name: identifierSchema })),
      async (c) => {
        await renameTable(context, readTableId(c), c.req.valid('json').name);
        return c.body(null, 204);
      },
    )
    .put(`${TABLE_PATH}/compaction`, validate('json', compactionSchema), async (c) => {
      const { loaded, ...input } = c.req.valid('json');
      await setTableCompaction(context, readTableId(c), input, loaded);
      return c.body(null, 204);
    })
    .put(`${TABLE_PATH}/snapshots`, validate('json', snapshotSchema), async (c) => {
      const { loaded, ...input } = c.req.valid('json');
      await setTableSnapshots(context, readTableId(c), input, loaded);
      return c.body(null, 204);
    })
    .put(`${TABLE_PATH}/policy`, validate('json', policyBodySchema), async (c) => {
      const { policy, loaded } = c.req.valid('json');
      await putTablePolicy(context, readTableId(c), policy, loaded);
      return c.body(null, 204);
    })
    .delete(`${TABLE_PATH}/policy`, async (c) => {
      await deleteTablePolicy(context, readTableId(c));
      return c.body(null, 204);
    })
    .put(`${TABLE_PATH}/tags`, validate('json', tagsBodySchema), async (c) => {
      await setTagsOfTable(context, readTableId(c), c.req.valid('json').tags);
      return c.body(null, 204);
    });

export const createTableBucketsRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .route('/', createBucketRoutes(context))
    .route('/', createTableRoutes(context))
    .route('/', createTableSettingsRoutes(context));
