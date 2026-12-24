import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import { publicAccessBlockChangesSchema } from '../shared/public-access-block.js';
import type { S3AreaRoutes } from '../shared/s3-area-context.js';
import {
  getAccountPublicAccessBlock,
  changeAccountPublicAccessBlock,
} from './account-settings-service.js';

export const createAccountSettingsRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get('/account-settings', async (c) =>
      c.json({ settings: { publicAccessBlock: await getAccountPublicAccessBlock(context) } }),
    )
    .put(
      '/account-settings/public-access-block',
      validate('json', publicAccessBlockChangesSchema),
      async (c) => {
        await changeAccountPublicAccessBlock(context, c.req.valid('json'));
        return c.body(null, 204);
      },
    );
