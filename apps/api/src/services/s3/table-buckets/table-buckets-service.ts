import {
  CreateTableBucketCommand,
  DeleteTableBucketCommand,
  DeleteTableBucketPolicyCommand,
  GetTableBucketCommand,
  GetTableBucketEncryptionCommand,
  GetTableBucketMaintenanceConfigurationCommand,
  GetTableBucketPolicyCommand,
  GetTableBucketStorageClassCommand,
  ListTableBucketsCommand,
  ListTagsForResourceCommand,
  PutTableBucketEncryptionCommand,
  PutTableBucketMaintenanceConfigurationCommand,
  PutTableBucketPolicyCommand,
  TagResourceCommand,
  UntagResourceCommand,
  type EncryptionConfiguration,
  type TableBucketSummary as SdkTableBucketSummary,
} from '@aws-sdk/client-s3tables';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { toEncryption, type Encryption, type EncryptionInput } from '../shared/encryption.js';
import {
  collectPages,
  assertPolicyUnchanged,
  hasErrorName,
  nullWhenMissing,
  toIso,
  type TagMap,
} from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';

const FILE_REMOVAL = 'icebergUnreferencedFileRemoval';
const RESERVED_TAG_PREFIX = 'aws:';
const DEFAULT_STORAGE_CLASS = 'STANDARD';

export type TableStorageClass = 'STANDARD' | 'INTELLIGENT_TIERING';

export interface TableBucketSummary {
  name: string;
  arn: string;
  region: string;
  creationDate: string | null;
  /** A bucket AWS makes for its own use, such as aws-s3 for S3 Metadata. */
  isAwsManaged: boolean;
}

/** Deletes files that no snapshot of a table refers to any more. */
export interface FileRemovalSettings {
  isEnabled: boolean;
  unreferencedDays: number | null;
  nonCurrentDays: number | null;
}

export interface TableBucketDetail extends TableBucketSummary {
  encryption: Encryption;
  storageClass: string;
  fileRemoval: FileRemovalSettings;
  policy: string | null;
  tags: TagMap;
}

export interface CreateTableBucketInput {
  name: string;
  encryption?: EncryptionInput;
  storageClass?: TableStorageClass;
  tags?: TagMap;
}

export interface FileRemovalInput {
  isEnabled: boolean;
  unreferencedDays: number;
  nonCurrentDays: number;
}

/** S3 Tables answers NotFoundException for a policy that was never set. */
export function isNotFoundException(error: unknown): boolean {
  return hasErrorName(error, 'NotFoundException');
}

export async function tableBucketArn(context: S3AreaContext, bucketName: string): Promise<string> {
  return `arn:aws:s3tables:${context.region}:${await context.accountId()}:bucket/${bucketName}`;
}

export function toSdkEncryption(
  encryption: EncryptionInput | undefined,
): EncryptionConfiguration | undefined {
  if (!encryption) return undefined;
  return encryption.type === 'aws:kms'
    ? { sseAlgorithm: 'aws:kms', kmsKeyArn: encryption.kmsKeyId }
    : { sseAlgorithm: 'AES256' };
}

function toSummary(context: S3AreaContext, bucket: SdkTableBucketSummary): TableBucketSummary {
  return {
    name: bucket.name ?? '',
    arn: bucket.arn ?? '',
    region: context.region,
    creationDate: toIso(bucket.createdAt),
    isAwsManaged: bucket.type === 'aws',
  };
}

export async function listTableBuckets(context: S3AreaContext): Promise<TableBucketSummary[]> {
  const buckets = await collectPages(async (continuationToken) => {
    const page = await context.s3Tables().send(new ListTableBucketsCommand({ continuationToken }));
    return { items: page.tableBuckets, nextToken: page.continuationToken };
  });
  return buckets.map((bucket) => toSummary(context, bucket));
}

export async function getTableTags(context: S3AreaContext, arn: string): Promise<TagMap> {
  const response = await context
    .s3Tables()
    .send(new ListTagsForResourceCommand({ resourceArn: arn }));
  return response.tags ?? {};
}

/** Makes the tags of a table bucket or a table equal to the given ones. */
/** AWS sets these tags itself: TagResource and UntagResource refuse them. */
function isReservedTagKey(key: string): boolean {
  return key.toLowerCase().startsWith(RESERVED_TAG_PREFIX);
}

/** Replaces the tags users can change; the ones AWS reserves stay as they are. */
export async function setTableTags(
  context: S3AreaContext,
  arn: string,
  tags: TagMap,
): Promise<void> {
  const userTags = Object.fromEntries(
    Object.entries(tags).filter(([key]) => !isReservedTagKey(key)),
  );
  const removedKeys = Object.keys(await getTableTags(context, arn)).filter(
    (key) => !(key in userTags) && !isReservedTagKey(key),
  );
  if (removedKeys.length > 0) {
    await context
      .s3Tables()
      .send(new UntagResourceCommand({ resourceArn: arn, tagKeys: removedKeys }));
  }
  if (Object.keys(userTags).length > 0) {
    await context.s3Tables().send(new TagResourceCommand({ resourceArn: arn, tags: userTags }));
  }
}

function getBucketPolicy(context: S3AreaContext, tableBucketARN: string): Promise<string | null> {
  return nullWhenMissing(async () => {
    const response = await context
      .s3Tables()
      .send(new GetTableBucketPolicyCommand({ tableBucketARN }));
    return response.resourcePolicy ?? null;
  }, isNotFoundException);
}

async function getBucketEncryption(
  context: S3AreaContext,
  tableBucketARN: string,
): Promise<Encryption> {
  const { encryptionConfiguration } = await context
    .s3Tables()
    .send(new GetTableBucketEncryptionCommand({ tableBucketARN }));
  return toEncryption(encryptionConfiguration?.sseAlgorithm, encryptionConfiguration?.kmsKeyArn);
}

async function getFileRemoval(
  context: S3AreaContext,
  tableBucketARN: string,
): Promise<FileRemovalSettings> {
  const { configuration } = await context
    .s3Tables()
    .send(new GetTableBucketMaintenanceConfigurationCommand({ tableBucketARN }));
  const fileRemoval = configuration?.[FILE_REMOVAL];
  const settings = fileRemoval?.settings?.[FILE_REMOVAL];
  return {
    isEnabled: fileRemoval?.status === 'enabled',
    unreferencedDays: settings?.unreferencedDays ?? null,
    nonCurrentDays: settings?.nonCurrentDays ?? null,
  };
}

export async function getTableBucket(
  context: S3AreaContext,
  name: string,
): Promise<TableBucketDetail> {
  const client = context.s3Tables();
  const tableBucketARN = await tableBucketArn(context, name);
  const bucket = await client.send(new GetTableBucketCommand({ tableBucketARN }));
  const [encryption, storage, fileRemoval, policy, tags] = await Promise.all([
    getBucketEncryption(context, tableBucketARN),
    client.send(new GetTableBucketStorageClassCommand({ tableBucketARN })),
    getFileRemoval(context, tableBucketARN),
    getBucketPolicy(context, tableBucketARN),
    getTableTags(context, tableBucketARN),
  ]);
  return {
    ...toSummary(context, bucket),
    encryption,
    storageClass: storage.storageClassConfiguration?.storageClass ?? DEFAULT_STORAGE_CLASS,
    fileRemoval,
    policy,
    tags,
  };
}

export async function createTableBucket(
  context: S3AreaContext,
  input: CreateTableBucketInput,
): Promise<TableBucketDetail> {
  await context.s3Tables().send(
    new CreateTableBucketCommand({
      name: input.name,
      encryptionConfiguration: toSdkEncryption(input.encryption),
      storageClassConfiguration: input.storageClass && { storageClass: input.storageClass },
      tags: input.tags,
    }),
  );
  return getTableBucket(context, input.name);
}

export async function deleteTableBucket(context: S3AreaContext, name: string): Promise<void> {
  const tableBucketARN = await tableBucketArn(context, name);
  await context.s3Tables().send(new DeleteTableBucketCommand({ tableBucketARN }));
}

export async function setTableBucketEncryption(
  context: S3AreaContext,
  name: string,
  encryption: EncryptionInput,
  loaded?: Encryption,
): Promise<void> {
  const tableBucketARN = await tableBucketArn(context, name);
  if (loaded) {
    const current = await getBucketEncryption(context, tableBucketARN);
    assertLoadedState(`The encryption of the table bucket "${name}"`, loaded, current);
  }
  await context.s3Tables().send(
    new PutTableBucketEncryptionCommand({
      tableBucketARN,
      encryptionConfiguration: toSdkEncryption(encryption),
    }),
  );
}

export async function setTableBucketFileRemoval(
  context: S3AreaContext,
  name: string,
  { isEnabled, unreferencedDays, nonCurrentDays }: FileRemovalInput,
  loaded?: FileRemovalSettings,
): Promise<void> {
  const tableBucketARN = await tableBucketArn(context, name);
  if (loaded) {
    const current = await getFileRemoval(context, tableBucketARN);
    assertLoadedState(`The file removal of the table bucket "${name}"`, loaded, current);
  }
  await context.s3Tables().send(
    new PutTableBucketMaintenanceConfigurationCommand({
      tableBucketARN,
      type: FILE_REMOVAL,
      value: {
        status: isEnabled ? 'enabled' : 'disabled',
        settings: { [FILE_REMOVAL]: { unreferencedDays, nonCurrentDays } },
      },
    }),
  );
}

export async function putTableBucketPolicy(
  context: S3AreaContext,
  name: string,
  resourcePolicy: string,
  loaded?: string | null,
): Promise<void> {
  const tableBucketARN = await tableBucketArn(context, name);
  await assertPolicyUnchanged(`The policy of the table bucket "${name}"`, loaded, () =>
    getBucketPolicy(context, tableBucketARN),
  );
  await context
    .s3Tables()
    .send(new PutTableBucketPolicyCommand({ tableBucketARN, resourcePolicy }));
}

export async function deleteTableBucketPolicy(context: S3AreaContext, name: string): Promise<void> {
  const tableBucketARN = await tableBucketArn(context, name);
  await context.s3Tables().send(new DeleteTableBucketPolicyCommand({ tableBucketARN }));
}
