import {
  GetBucketAccelerateConfigurationCommand,
  GetBucketRequestPaymentCommand,
  PutBucketAccelerateConfigurationCommand,
  PutBucketRequestPaymentCommand,
} from '@aws-sdk/client-s3';
import type { S3Context } from '../s3-context.js';

export interface TransferSetting {
  enabled: boolean;
}

export async function getTransferAcceleration(
  context: S3Context,
  bucket: string,
): Promise<TransferSetting> {
  const response = await context
    .s3()
    .send(new GetBucketAccelerateConfigurationCommand({ Bucket: bucket }));
  return { enabled: response.Status === 'Enabled' };
}

export async function setTransferAcceleration(
  context: S3Context,
  bucket: string,
  enabled: boolean,
): Promise<void> {
  await context.s3().send(
    new PutBucketAccelerateConfigurationCommand({
      Bucket: bucket,
      AccelerateConfiguration: { Status: enabled ? 'Enabled' : 'Suspended' },
    }),
  );
}

export async function getRequesterPays(
  context: S3Context,
  bucket: string,
): Promise<TransferSetting> {
  const response = await context.s3().send(new GetBucketRequestPaymentCommand({ Bucket: bucket }));
  return { enabled: response.Payer === 'Requester' };
}

export async function setRequesterPays(
  context: S3Context,
  bucket: string,
  enabled: boolean,
): Promise<void> {
  await context.s3().send(
    new PutBucketRequestPaymentCommand({
      Bucket: bucket,
      RequestPaymentConfiguration: { Payer: enabled ? 'Requester' : 'BucketOwner' },
    }),
  );
}
