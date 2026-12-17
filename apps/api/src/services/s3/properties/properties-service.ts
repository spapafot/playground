import {
  GetBucketAbacCommand,
  GetBucketVersioningCommand,
  PutBucketAbacCommand,
  PutBucketVersioningCommand,
} from '@aws-sdk/client-s3';
import {
  type BucketNotifications,
  getBucketNotifications,
} from '../notifications/notifications-service.js';
import { loadSection, type Section, type TagMap } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import { type AccessLogging, getAccessLogging } from './access-logging.js';
import { getBucketTags } from './bucket-tags.js';
import { type BucketEncryption, getEncryption } from './encryption.js';
import { type ArchiveConfiguration, listArchiveConfigurations } from './intelligent-tiering.js';
import { type BucketObjectLock, getObjectLock } from './object-lock.js';
import { getStaticWebsite, type StaticWebsite } from './static-website.js';
import {
  getRequesterPays,
  getTransferAcceleration,
  type TransferSetting,
} from './transfer-settings.js';

export interface BucketVersioning {
  status: 'Enabled' | 'Suspended' | 'Disabled';
  mfaDelete: 'Enabled' | 'Disabled';
}

export interface BucketProperties {
  versioning: Section<BucketVersioning>;
  abac: Section<{ enabled: boolean }>;
  tags: Section<TagMap>;
  encryption: Section<BucketEncryption | null>;
  archiveConfigurations: Section<ArchiveConfiguration[]>;
  accessLogging: Section<AccessLogging | null>;
  notifications: Section<BucketNotifications>;
  transferAcceleration: Section<TransferSetting>;
  objectLock: Section<BucketObjectLock>;
  requesterPays: Section<TransferSetting>;
  website: Section<StaticWebsite | null>;
}

async function getVersioning(context: S3Context, bucket: string): Promise<BucketVersioning> {
  const response = await context.s3().send(new GetBucketVersioningCommand({ Bucket: bucket }));
  return { status: response.Status ?? 'Disabled', mfaDelete: response.MFADelete ?? 'Disabled' };
}

async function getAbac(context: S3Context, bucket: string): Promise<{ enabled: boolean }> {
  const response = await context.s3().send(new GetBucketAbacCommand({ Bucket: bucket }));
  return { enabled: response.AbacStatus?.Status === 'Enabled' };
}

export async function getBucketProperties(
  context: S3Context,
  bucket: string,
): Promise<BucketProperties> {
  const [
    versioning,
    abac,
    tags,
    encryption,
    archiveConfigurations,
    accessLogging,
    notifications,
    transferAcceleration,
    objectLock,
    requesterPays,
    website,
  ] = await Promise.all([
    loadSection<BucketVersioning>(() => getVersioning(context, bucket), {
      status: 'Disabled',
      mfaDelete: 'Disabled',
    }),
    loadSection(() => getAbac(context, bucket), { enabled: false }),
    loadSection(() => getBucketTags(context, bucket), {}),
    loadSection(() => getEncryption(context, bucket), null),
    loadSection(() => listArchiveConfigurations(context, bucket), []),
    loadSection(() => getAccessLogging(context, bucket), null),
    loadSection(() => getBucketNotifications(context, bucket), {
      eventBridgeEnabled: false,
      eventNotifications: [],
    }),
    loadSection(() => getTransferAcceleration(context, bucket), { enabled: false }),
    loadSection<BucketObjectLock>(() => getObjectLock(context, bucket), {
      enabled: false,
      defaultRetention: null,
    }),
    loadSection(() => getRequesterPays(context, bucket), { enabled: false }),
    loadSection(() => getStaticWebsite(context, bucket), null),
  ]);
  return {
    versioning,
    abac,
    tags,
    encryption,
    archiveConfigurations,
    accessLogging,
    notifications,
    transferAcceleration,
    objectLock,
    requesterPays,
    website,
  };
}

export async function setVersioning(
  context: S3Context,
  bucket: string,
  enabled: boolean,
): Promise<void> {
  await context.s3().send(
    new PutBucketVersioningCommand({
      Bucket: bucket,
      VersioningConfiguration: { Status: enabled ? 'Enabled' : 'Suspended' },
    }),
  );
}

export async function setAbac(context: S3Context, bucket: string, enabled: boolean): Promise<void> {
  await context.s3().send(
    new PutBucketAbacCommand({
      Bucket: bucket,
      AbacStatus: { Status: enabled ? 'Enabled' : 'Disabled' },
    }),
  );
}
