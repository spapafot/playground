import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { tagsSchema } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { encryptionSchema, metadataSchema, storageClassSchema } from '../s3-object-settings.js';
import { actionTargetsSchema } from './action-targets.js';
import {
  copyObjects,
  editMetadata,
  editTags,
  getTotalSize,
  makePublic,
  moveObjects,
  renameObject,
  restoreObjects,
  setObjectEncryption,
  setStorageClass,
} from './object-actions-service.js';

const targetsSchema = z.object({ targets: actionTargetsSchema });
const editModeSchema = z.enum(['add', 'replace']);

/** With the state of the only object, a replace saves what the user changed in it. */
const editMetadataSchema = targetsSchema.extend({
  mode: editModeSchema,
  metadata: metadataSchema,
  loaded: z
    .object({
      system: z.record(z.string(), z.string()),
      user: z.record(z.string(), z.string()),
    })
    .optional(),
});
const editTagsSchema = targetsSchema.extend({
  mode: editModeSchema,
  tags: tagsSchema,
  loaded: tagsSchema.optional(),
});
const copySchema = targetsSchema.extend({
  basePrefix: z.string().default(''),
  destinationBucket: z.string().min(1),
  destinationPrefix: z
    .string()
    .refine((prefix) => !prefix || prefix.endsWith('/'), 'A folder ends with a slash (/)')
    .default(''),
  copiesSettings: z.boolean(),
});
const renameSchema = z.object({
  key: z.string().min(1),
  newName: z
    .string()
    .min(1)
    .refine((name) => !name.includes('/'), "A name can't contain a slash (/)"),
});
const restoreSchema = targetsSchema.extend({
  days: z.number().int().positive(),
  tier: z.enum(['Standard', 'Bulk', 'Expedited']),
});

/**
 * The console's "Actions" on objects and folders (/buckets/:bucket/object-actions/<action>). They
 * answer 200 with how many objects succeeded and why the others failed.
 */
export function createObjectActionsRoutes(context: S3Context): Hono {
  const routes = new Hono();
  const path = '/buckets/:bucket/object-actions';

  routes.post(`${path}/copy`, validate('json', copySchema), async (c) =>
    c.json(await copyObjects(context, c.req.param('bucket'), c.req.valid('json'))),
  );

  routes.post(`${path}/move`, validate('json', copySchema), async (c) =>
    c.json(await moveObjects(context, c.req.param('bucket'), c.req.valid('json'))),
  );

  routes.post(`${path}/rename`, validate('json', renameSchema), async (c) => {
    const { key, newName } = c.req.valid('json');
    const bucket = c.req.param('bucket');
    return c.json({ key: await renameObject(context, { bucket, key }, newName) });
  });

  routes.post(
    `${path}/storage-class`,
    validate('json', targetsSchema.extend({ storageClass: storageClassSchema })),
    async (c) => {
      const { targets, storageClass } = c.req.valid('json');
      return c.json(await setStorageClass(context, c.req.param('bucket'), targets, storageClass));
    },
  );

  routes.post(
    `${path}/encryption`,
    validate('json', targetsSchema.extend({ encryption: encryptionSchema.nullable() })),
    async (c) => {
      const { targets, encryption } = c.req.valid('json');
      return c.json(await setObjectEncryption(context, c.req.param('bucket'), targets, encryption));
    },
  );

  routes.post(`${path}/metadata`, validate('json', editMetadataSchema), async (c) => {
    const { targets, mode, metadata, loaded } = c.req.valid('json');
    return c.json(
      await editMetadata(context, c.req.param('bucket'), targets, mode, metadata, loaded),
    );
  });

  routes.post(`${path}/tags`, validate('json', editTagsSchema), async (c) => {
    const { targets, mode, ...change } = c.req.valid('json');
    return c.json(await editTags(context, c.req.param('bucket'), targets, mode, change));
  });

  routes.post(`${path}/make-public`, validate('json', targetsSchema), async (c) =>
    c.json(await makePublic(context, c.req.param('bucket'), c.req.valid('json').targets)),
  );

  routes.post(`${path}/restore`, validate('json', restoreSchema), async (c) => {
    const { targets, days, tier } = c.req.valid('json');
    return c.json(await restoreObjects(context, c.req.param('bucket'), targets, days, tier));
  });

  routes.post(`${path}/total-size`, validate('json', targetsSchema), async (c) =>
    c.json(await getTotalSize(context, c.req.param('bucket'), c.req.valid('json').targets)),
  );

  return routes;
}
