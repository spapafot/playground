import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { tagsSchema } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { accessLoggingSchema, setAccessLogging } from './access-logging.js';
import { setBucketTags } from './bucket-tags.js';
import { bucketEncryptionChangesSchema, changeEncryption } from './encryption.js';
import {
  archiveConfigurationSchema,
  deleteArchiveConfiguration,
  putArchiveConfiguration,
} from './intelligent-tiering.js';
import { objectLockSchema, setObjectLock } from './object-lock.js';
import { getBucketProperties, setAbac, setVersioning } from './properties-service.js';
import {
  deleteStaticWebsite,
  loadedWebsiteSchema,
  saveWebsiteSchema,
  setStaticWebsite,
} from './static-website.js';
import { setRequesterPays, setTransferAcceleration } from './transfer-settings.js';

type SwitchSetter = (context: S3Context, bucket: string, enabled: boolean) => Promise<void>;

const switchSchema = z.object({ enabled: z.boolean() });
const bucketTagsSchema = z.object({
  tags: tagsSchema,
  /** The tags as the page last read them. */
  loaded: tagsSchema.optional(),
});

/** The settings that are only on or off, by the last segment of their route. */
const SWITCHES: Record<string, SwitchSetter> = {
  versioning: setVersioning,
  abac: setAbac,
  'transfer-acceleration': setTransferAcceleration,
  'requester-pays': setRequesterPays,
};

/** The bucket page's Properties tab (/buckets/:bucket/properties and one route per setting). */
export function createPropertiesRoutes(context: S3Context): Hono {
  const routes = new Hono();

  routes.get('/buckets/:bucket/properties', async (c) =>
    c.json(await getBucketProperties(context, c.req.param('bucket'))),
  );

  for (const [segment, setEnabled] of Object.entries(SWITCHES)) {
    routes.put(`/buckets/:bucket/${segment}`, validate('json', switchSchema), async (c) => {
      await setEnabled(context, c.req.param('bucket'), c.req.valid('json').enabled);
      return c.body(null, 204);
    });
  }

  routes.put('/buckets/:bucket/tags', validate('json', bucketTagsSchema), async (c) => {
    await setBucketTags(context, c.req.param('bucket'), c.req.valid('json'));
    return c.body(null, 204);
  });

  routes.put(
    '/buckets/:bucket/encryption',
    validate('json', bucketEncryptionChangesSchema),
    async (c) => {
      await changeEncryption(context, c.req.param('bucket'), c.req.valid('json'));
      return c.body(null, 204);
    },
  );

  routes.put(
    '/buckets/:bucket/access-logging',
    validate('json', accessLoggingSchema),
    async (c) => {
      const { logging, loaded } = c.req.valid('json');
      await setAccessLogging(context, c.req.param('bucket'), logging, loaded);
      return c.body(null, 204);
    },
  );

  routes.put('/buckets/:bucket/object-lock', validate('json', objectLockSchema), async (c) => {
    const { defaultRetention, loaded } = c.req.valid('json');
    await setObjectLock(context, c.req.param('bucket'), defaultRetention, loaded);
    return c.body(null, 204);
  });

  routes.put('/buckets/:bucket/website', validate('json', saveWebsiteSchema), async (c) => {
    const { loaded, ...website } = c.req.valid('json');
    await setStaticWebsite(context, c.req.param('bucket'), website, loaded);
    return c.body(null, 204);
  });

  routes.delete('/buckets/:bucket/website', validate('json', loadedWebsiteSchema), async (c) => {
    await deleteStaticWebsite(context, c.req.param('bucket'), c.req.valid('json').loaded);
    return c.body(null, 204);
  });

  routes.put(
    '/buckets/:bucket/archive-configurations',
    validate('json', archiveConfigurationSchema),
    async (c) => {
      const { loaded, ...configuration } = c.req.valid('json');
      await putArchiveConfiguration(context, c.req.param('bucket'), configuration, loaded);
      return c.body(null, 204);
    },
  );

  routes.delete('/buckets/:bucket/archive-configurations/:name', async (c) => {
    const { bucket, name } = c.req.param();
    await deleteArchiveConfiguration(context, bucket, name);
    return c.body(null, 204);
  });

  return routes;
}
