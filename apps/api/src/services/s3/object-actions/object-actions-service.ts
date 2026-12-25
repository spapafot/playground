import {
  DeleteObjectCommand,
  GetObjectTaggingCommand,
  PutObjectAclCommand,
  PutObjectTaggingCommand,
  RestoreObjectCommand,
  type StorageClass,
  type Tier,
} from '@aws-sdk/client-s3';
import { afterFinalStep, withReportedRollback } from '../../shared/reported-rollback.js';
import { headObject } from '../objects/object-details.js';
import { listKeysUnder } from '../objects/object-listing.js';
import { type ObjectRef, toSdkRef } from '../objects/object-ref.js';
import { fromTagSet, isAwsError, toTagSet } from '../s3-common.js';
import type { S3Context } from '../s3-context.js';
import type { EncryptionInput, MetadataInput } from '../s3-object-settings.js';
import { applyTagsChange, type TagsChange } from '../../shared/save-tags.js';
import {
  type ActionResult,
  type ActionTargets,
  resolveTargets,
  runForEach,
} from './action-targets.js';
import {
  copyObjectPlain,
  copyObjectWithSettings,
  setSharedGrants,
  toS3Uri,
  writeCopy,
} from './copy-object.js';

export type EditMode = 'add' | 'replace';

export interface CopyInput {
  targets: ActionTargets;
  /** The folder the objects were chosen in; what follows it in their keys is kept. */
  basePrefix: string;
  destinationBucket: string;
  destinationPrefix: string;
  /** Whether storage class, encryption and ACL come along. */
  copiesSettings: boolean;
}

function requestError(name: string, message: string, httpStatusCode: number): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode } });
}

function getParentPrefix(key: string): string {
  return key.slice(0, key.lastIndexOf('/') + 1);
}

function toDestination(
  { key }: ObjectRef,
  { basePrefix, destinationBucket, destinationPrefix }: CopyInput,
): ObjectRef {
  const basis = key.startsWith(basePrefix) ? basePrefix : getParentPrefix(key);
  return { bucket: destinationBucket, key: `${destinationPrefix}${key.slice(basis.length)}` };
}

function copyOne(
  context: S3Context,
  source: ObjectRef,
  destination: ObjectRef,
  copiesSettings: boolean,
): Promise<void> {
  return copiesSettings
    ? copyObjectWithSettings(context, source, destination)
    : copyObjectPlain(context, source, destination);
}

export async function copyObjects(
  context: S3Context,
  bucket: string,
  input: CopyInput,
): Promise<ActionResult> {
  const sources = await resolveTargets(context, bucket, input.targets);
  return runForEach(sources, (source) =>
    copyOne(context, source, toDestination(source, input), input.copiesSettings),
  );
}

async function deleteObject(context: S3Context, object: ObjectRef): Promise<void> {
  await context.s3().send(new DeleteObjectCommand(toSdkRef(object)));
}

/** S3 can't move objects, so each one is copied and then deleted. */
export async function moveObjects(
  context: S3Context,
  bucket: string,
  input: CopyInput,
): Promise<ActionResult> {
  // Moving an object onto itself would delete it
  const staysInPlace =
    input.destinationBucket === bucket &&
    (input.destinationPrefix === input.basePrefix ||
      input.targets.prefixes.some((prefix) => input.destinationPrefix.startsWith(prefix)));
  if (staysInPlace) {
    throw requestError(
      'InvalidDestination',
      'Choose a destination outside the folder the objects are in.',
      400,
    );
  }
  const sources = await resolveTargets(context, bucket, input.targets);
  return runForEach(sources, async (source) => {
    const destination = toDestination(source, input);
    await copyOne(context, source, destination, input.copiesSettings);
    await afterFinalStep(
      `The object was copied to ${toS3Uri(destination)}, but the original could not be deleted.`,
      () => deleteObject(context, source),
    );
  });
}

async function objectExists(context: S3Context, object: ObjectRef): Promise<boolean> {
  try {
    await headObject(context, object);
    return true;
  } catch (error) {
    if (isAwsError(error, 'NotFound')) return false;
    throw error;
  }
}

/** Gives an object another name in the same folder and returns its new key. */
export async function renameObject(
  context: S3Context,
  source: ObjectRef,
  newName: string,
): Promise<string> {
  const destination = { bucket: source.bucket, key: `${getParentPrefix(source.key)}${newName}` };
  if (await objectExists(context, destination)) {
    throw requestError('ObjectAlreadyExists', `${destination.key} already exists.`, 409);
  }
  await withReportedRollback(`A copy stays at ${toS3Uri(destination)}.`, async (onFailure) => {
    const copy = await writeCopy(context, source, destination);
    onFailure(() => deleteObject(context, copy.object));
    await setSharedGrants(context, copy);
    await deleteObject(context, source);
  });
  return destination.key;
}

export async function setStorageClass(
  context: S3Context,
  bucket: string,
  targets: ActionTargets,
  storageClass: StorageClass,
): Promise<ActionResult> {
  return runForEach(await resolveTargets(context, bucket, targets), (object) =>
    copyObjectWithSettings(context, object, object, { storageClass }),
  );
}

export async function setObjectEncryption(
  context: S3Context,
  bucket: string,
  targets: ActionTargets,
  encryption: EncryptionInput | null,
): Promise<ActionResult> {
  return runForEach(await resolveTargets(context, bucket, targets), (object) =>
    copyObjectWithSettings(context, object, object, { encryption }),
  );
}

export async function editMetadata(
  context: S3Context,
  bucket: string,
  targets: ActionTargets,
  mode: EditMode,
  metadata: MetadataInput,
  /** What the page read, when it shows the metadata of one object. */
  loaded?: MetadataInput,
): Promise<ActionResult> {
  const change = (kind: keyof MetadataInput, current: Record<string, string>) =>
    mode === 'add'
      ? { ...current, ...metadata[kind] }
      : applyTagsChange(current, { tags: metadata[kind], loaded: loaded?.[kind] });
  const changeMetadata = (current: MetadataInput): MetadataInput => ({
    system: change('system', current.system),
    user: change('user', current.user),
  });
  return runForEach(await resolveTargets(context, bucket, targets), (object) =>
    copyObjectWithSettings(context, object, object, { changeMetadata }),
  );
}

export async function editTags(
  context: S3Context,
  bucket: string,
  targets: ActionTargets,
  mode: EditMode,
  change: TagsChange,
): Promise<ActionResult> {
  return runForEach(await resolveTargets(context, bucket, targets), async (object) => {
    const { TagSet } = await context.s3().send(new GetObjectTaggingCommand(toSdkRef(object)));
    const current = fromTagSet(TagSet);
    const tags = mode === 'add' ? { ...current, ...change.tags } : applyTagsChange(current, change);
    await context
      .s3()
      .send(
        new PutObjectTaggingCommand({ ...toSdkRef(object), Tagging: { TagSet: toTagSet(tags) } }),
      );
  });
}

export async function makePublic(
  context: S3Context,
  bucket: string,
  targets: ActionTargets,
): Promise<ActionResult> {
  return runForEach(await resolveTargets(context, bucket, targets), async (object) => {
    await context.s3().send(new PutObjectAclCommand({ ...toSdkRef(object), ACL: 'public-read' }));
  });
}

export async function restoreObjects(
  context: S3Context,
  bucket: string,
  targets: ActionTargets,
  days: number,
  tier: Tier,
): Promise<ActionResult> {
  return runForEach(await resolveTargets(context, bucket, targets), async (object) => {
    await context.s3().send(
      new RestoreObjectCommand({
        ...toSdkRef(object),
        RestoreRequest: { Days: days, GlacierJobParameters: { Tier: tier } },
      }),
    );
  });
}

export interface TotalSize {
  objectCount: number;
  totalSize: number;
}

export async function getTotalSize(
  context: S3Context,
  bucket: string,
  targets: ActionTargets,
): Promise<TotalSize> {
  const sizes: number[] = [];
  for (const object of targets.objects) {
    const head = await headObject(context, { bucket, ...object });
    sizes.push(head.ContentLength ?? 0);
  }
  for (const prefix of targets.prefixes) {
    sizes.push(...(await listKeysUnder(context, bucket, prefix)).map(({ size }) => size));
  }
  return {
    objectCount: sizes.length,
    totalSize: sizes.reduce((total, size) => total + size, 0),
  };
}
