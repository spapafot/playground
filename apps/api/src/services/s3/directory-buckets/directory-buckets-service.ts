import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteBucketPolicyCommand,
  DeleteObjectsCommand,
  GetBucketEncryptionCommand,
  GetBucketPolicyCommand,
  ListObjectsV2Command,
  PutBucketEncryptionCommand,
  PutBucketPolicyCommand,
  type ServerSideEncryptionRule,
} from '@aws-sdk/client-s3';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { getControlTags, setControlTags } from '../shared/control-tags.js';
import { toEncryption, type Encryption, type EncryptionInput } from '../shared/encryption.js';
import { directoryBucketName } from '../shared/directory-bucket-name.js';
import {
  assertPolicyUnchanged,
  hasErrorName,
  nullWhenMissing,
  toOptionalS3Tags,
  type TagMap,
} from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import type { TagsChange } from '../../shared/save-tags.js';
import {
  findDirectoryBucket,
  listDirectoryBuckets,
  type DirectoryBucketSummary,
} from './directory-bucket-list.js';

const NO_POLICY_ERROR = 'NoSuchBucketPolicy';

export interface DirectoryBucketDetail extends DirectoryBucketSummary {
  encryption: Encryption;
  policy: string | null;
  tags: TagMap;
}

export interface CreateDirectoryBucketInput {
  baseName: string;
  availabilityZoneId: string;
  encryption?: EncryptionInput;
  tags?: TagMap;
}

async function readEncryptionRule(
  context: S3AreaContext,
  name: string,
): Promise<ServerSideEncryptionRule | undefined> {
  const response = await context.s3().send(new GetBucketEncryptionCommand({ Bucket: name }));
  return response.ServerSideEncryptionConfiguration?.Rules?.[0];
}

function fromEncryptionRule(rule: ServerSideEncryptionRule | undefined): Encryption {
  const settings = rule?.ApplyServerSideEncryptionByDefault;
  return toEncryption(settings?.SSEAlgorithm, settings?.KMSMasterKeyID);
}

function getPolicy(context: S3AreaContext, name: string): Promise<string | null> {
  return nullWhenMissing(
    async () => {
      const response = await context.s3().send(new GetBucketPolicyCommand({ Bucket: name }));
      return response.Policy ?? null;
    },
    (error) => hasErrorName(error, NO_POLICY_ERROR),
  );
}

export async function getDirectoryBucket(
  context: S3AreaContext,
  name: string,
): Promise<DirectoryBucketDetail> {
  const summary = await findDirectoryBucket(context.s3(), context.region, name);
  const [encryption, policy, tags] = await Promise.all([
    readEncryptionRule(context, name).then(fromEncryptionRule),
    getPolicy(context, name),
    getControlTags(context, summary.arn),
  ]);
  return { ...summary, encryption, policy, tags };
}

export async function setDirectoryBucketEncryption(
  context: S3AreaContext,
  name: string,
  encryption: EncryptionInput,
  loaded?: Encryption,
): Promise<void> {
  const stored = await readEncryptionRule(context, name);
  assertLoadedState(`The encryption of the bucket "${name}"`, loaded, fromEncryptionRule(stored));
  const isKms = encryption.type === 'aws:kms';
  await context.s3().send(
    new PutBucketEncryptionCommand({
      Bucket: name,
      ServerSideEncryptionConfiguration: {
        Rules: [
          {
            // Keeps the blocked encryption types, which the form doesn't know
            ...stored,
            ApplyServerSideEncryptionByDefault: {
              SSEAlgorithm: encryption.type,
              KMSMasterKeyID: isKms ? encryption.kmsKeyId : undefined,
            },
            // Directory buckets always use an S3 Bucket Key with KMS
            BucketKeyEnabled: isKms,
          },
        ],
      },
    }),
  );
}

export async function createDirectoryBucket(
  context: S3AreaContext,
  input: CreateDirectoryBucketInput,
): Promise<DirectoryBucketDetail> {
  const name = directoryBucketName(input.baseName, input.availabilityZoneId);
  const buckets = await listDirectoryBuckets(context.s3(), context.region);
  if (buckets.some((bucket) => bucket.name === name)) {
    // The emulator answers a repeated create with success and would keep the old settings
    throw Object.assign(new Error(`The bucket ${name} already exists.`), {
      name: 'BucketAlreadyOwnedByYou',
      $metadata: { httpStatusCode: 409 },
    });
  }
  await context.s3().send(
    new CreateBucketCommand({
      Bucket: name,
      CreateBucketConfiguration: {
        Location: { Type: 'AvailabilityZone', Name: input.availabilityZoneId },
        Bucket: { Type: 'Directory', DataRedundancy: 'SingleAvailabilityZone' },
        Tags: toOptionalS3Tags(input.tags),
      },
    }),
  );
  if (input.encryption?.type === 'aws:kms') {
    await setDirectoryBucketEncryption(context, name, input.encryption);
  }
  return getDirectoryBucket(context, name);
}

/** Deletes every object. Directory buckets have no versions. */
export async function emptyDirectoryBucket(context: S3AreaContext, name: string): Promise<number> {
  let deletedCount = 0;
  for (;;) {
    // Lists from the start each time, because the deleted page is gone
    const page = await context.s3().send(new ListObjectsV2Command({ Bucket: name }));
    const keys = (page.Contents ?? []).flatMap(({ Key }) => (Key ? [{ Key }] : []));
    if (keys.length === 0) return deletedCount;
    const result = await context
      .s3()
      .send(new DeleteObjectsCommand({ Bucket: name, Delete: { Objects: keys, Quiet: true } }));
    const [failure] = result.Errors ?? [];
    if (failure) throw new Error(`${failure.Key ?? ''}: ${failure.Message ?? 'not deleted'}`);
    deletedCount += keys.length;
  }
}

export async function deleteDirectoryBucket(context: S3AreaContext, name: string): Promise<void> {
  await context.s3().send(new DeleteBucketCommand({ Bucket: name }));
}

export async function putDirectoryBucketPolicy(
  context: S3AreaContext,
  name: string,
  policy: string,
  loaded?: string | null,
): Promise<void> {
  await assertPolicyUnchanged(`The policy of the bucket "${name}"`, loaded, () =>
    getPolicy(context, name),
  );
  await context.s3().send(new PutBucketPolicyCommand({ Bucket: name, Policy: policy }));
}

export async function deleteDirectoryBucketPolicy(
  context: S3AreaContext,
  name: string,
): Promise<void> {
  await context.s3().send(new DeleteBucketPolicyCommand({ Bucket: name }));
}

export async function setDirectoryBucketTags(
  context: S3AreaContext,
  name: string,
  change: TagsChange,
): Promise<void> {
  const { arn } = await findDirectoryBucket(context.s3(), context.region, name);
  await setControlTags(context, arn, change);
}
