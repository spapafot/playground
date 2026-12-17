import {
  GetPublicAccessBlockCommand,
  PutPublicAccessBlockCommand,
} from '@aws-sdk/client-s3-control';
import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import {
  publicAccessBlockSchema,
  toPublicAccessBlock,
  toSdkPublicAccessBlock,
  type PublicAccessBlock,
} from '../shared/public-access-block.js';
import { hasErrorName, nullWhenMissing } from '../shared/s3-area-common.js';
import type { S3AreaContext, S3AreaRoutes } from '../shared/s3-area-context.js';

const NOT_CONFIGURED_ERROR = 'NoSuchPublicAccessBlockConfiguration';

/** Block Public Access of the account. An account that never set it blocks nothing. */
async function getAccountPublicAccessBlock(context: S3AreaContext): Promise<PublicAccessBlock> {
  const AccountId = await context.accountId();
  const response = await nullWhenMissing(
    () => context.s3Control().send(new GetPublicAccessBlockCommand({ AccountId })),
    (error) => hasErrorName(error, NOT_CONFIGURED_ERROR),
  );
  return toPublicAccessBlock(response?.PublicAccessBlockConfiguration);
}

async function putAccountPublicAccessBlock(
  context: S3AreaContext,
  settings: PublicAccessBlock,
): Promise<void> {
  await context.s3Control().send(
    new PutPublicAccessBlockCommand({
      AccountId: await context.accountId(),
      PublicAccessBlockConfiguration: toSdkPublicAccessBlock(settings),
    }),
  );
}

export const createAccountSettingsRoutes: S3AreaRoutes = (context) =>
  new Hono()
    .get('/account-settings', async (c) =>
      c.json({ settings: { publicAccessBlock: await getAccountPublicAccessBlock(context) } }),
    )
    .put(
      '/account-settings/public-access-block',
      validate('json', publicAccessBlockSchema),
      async (c) => {
        await putAccountPublicAccessBlock(context, c.req.valid('json'));
        return c.body(null, 204);
      },
    );
