import {
  GetPublicAccessBlockCommand,
  PutPublicAccessBlockCommand,
} from '@aws-sdk/client-s3-control';
import {
  toPublicAccessBlock,
  toSdkPublicAccessBlock,
  type PublicAccessBlock,
} from '../shared/public-access-block.js';
import { hasErrorName, nullWhenMissing } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';

const NOT_CONFIGURED_ERROR = 'NoSuchPublicAccessBlockConfiguration';

/** Block Public Access of the account. An account that never set it blocks nothing. */
export async function getAccountPublicAccessBlock(
  context: S3AreaContext,
): Promise<PublicAccessBlock> {
  const AccountId = await context.accountId();
  const response = await nullWhenMissing(
    () => context.s3Control().send(new GetPublicAccessBlockCommand({ AccountId })),
    (error) => hasErrorName(error, NOT_CONFIGURED_ERROR),
  );
  return toPublicAccessBlock(response?.PublicAccessBlockConfiguration);
}

export async function putAccountPublicAccessBlock(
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
