import { setTimeout as sleep } from 'node:timers/promises';
import {
  CreateFileSystemCommand,
  DeleteFileSystemCommand,
  DeleteFileSystemPolicyCommand,
  GetFileSystemCommand,
  GetFileSystemPolicyCommand,
  GetSynchronizationConfigurationCommand,
  ListFileSystemsCommand,
  ListTagsForResourceCommand,
  PutFileSystemPolicyCommand,
  PutSynchronizationConfigurationCommand,
  TagResourceCommand,
  UntagResourceCommand,
  type ImportDataRule,
} from '@aws-sdk/client-s3files';
import { bucketArn, bucketNameFromArn } from '../shared/s3-arns.js';
import {
  collectPages,
  hasErrorName,
  notFound,
  nullWhenMissing,
  toIso,
  type TagMap,
} from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import {
  createFileSystemAccessPoint,
  deleteFileSystemAccessPoint,
  isMalformedIdError,
  listFileSystemAccessPoints,
} from './file-system-access-points.js';
import { toFileSystemTags } from './file-system-tags.js';
import { createMountTarget, deleteMountTarget, listMountTargets } from './mount-targets.js';

const NOT_FOUND_ERROR = 'ResourceNotFoundException';
const MOUNT_TARGET_POLL_MS = 200;
const MOUNT_TARGET_POLL_LIMIT = 50;

export interface FileSystemSummary {
  id: string;
  arn: string;
  name: string | null;
  bucketName: string;
  status: string;
  statusMessage: string | null;
  creationDate: string | null;
}

export interface ImportRule {
  prefix: string;
  trigger: 'ON_DIRECTORY_FIRST_ACCESS' | 'ON_FILE_ACCESS';
  /** Larger files stay in the bucket until they are read. */
  sizeLessThan: number;
}

export interface Synchronization {
  importRules: ImportRule[];
  expirationDays: number;
}

export interface FileSystemDetail extends FileSystemSummary {
  prefix: string;
  roleArn: string;
  kmsKeyId: string | null;
  policy: string | null;
  /** Null while the file system runs on the service's defaults. */
  synchronization: Synchronization | null;
  tags: TagMap;
}

export interface CreateFileSystemInput {
  bucketName: string;
  prefix?: string;
  roleArn: string;
  /** One subnet per Availability Zone; each gets a mount target. */
  subnetIds: string[];
  tags?: TagMap;
}

export interface CreatedFileSystem {
  fileSystem: FileSystemDetail;
  /** What could not be created beside the file system. */
  warnings: string[];
}

function isMissing(error: unknown): boolean {
  return hasErrorName(error, NOT_FOUND_ERROR);
}

export async function listFileSystems(
  context: S3AreaContext,
  bucketName?: string,
): Promise<FileSystemSummary[]> {
  const bucket = bucketName && bucketArn(bucketName);
  const fileSystems = await collectPages(async (nextToken) => {
    const page = await context.s3Files().send(new ListFileSystemsCommand({ bucket, nextToken }));
    return { items: page.fileSystems, nextToken: page.nextToken };
  });
  return fileSystems.map((fileSystem) => ({
    id: fileSystem.fileSystemId ?? '',
    arn: fileSystem.fileSystemArn ?? '',
    name: fileSystem.name ?? null,
    bucketName: bucketNameFromArn(fileSystem.bucket ?? ''),
    status: fileSystem.status ?? '',
    statusMessage: fileSystem.statusMessage ?? null,
    creationDate: toIso(fileSystem.creationTime),
  }));
}

async function getSynchronization(
  context: S3AreaContext,
  fileSystemId: string,
): Promise<(Synchronization & { version: number | undefined }) | null> {
  const response = await nullWhenMissing(
    () => context.s3Files().send(new GetSynchronizationConfigurationCommand({ fileSystemId })),
    isMissing,
  );
  if (!response) return null;
  return {
    importRules: (response.importDataRules ?? []).map((rule: ImportDataRule) => ({
      prefix: rule.prefix ?? '',
      trigger: rule.trigger ?? 'ON_DIRECTORY_FIRST_ACCESS',
      sizeLessThan: rule.sizeLessThan ?? 0,
    })),
    expirationDays: response.expirationDataRules?.[0]?.daysAfterLastAccess ?? 0,
    version: response.latestVersionNumber,
  };
}

async function getTags(context: S3AreaContext, resourceId: string): Promise<TagMap> {
  const tags = await collectPages(async (nextToken) => {
    const page = await context
      .s3Files()
      .send(new ListTagsForResourceCommand({ resourceId, nextToken }));
    return { items: page.tags, nextToken: page.nextToken };
  });
  return Object.fromEntries(tags.map(({ key, value }) => [key ?? '', value ?? '']));
}

export async function getFileSystem(
  context: S3AreaContext,
  fileSystemId: string,
): Promise<FileSystemDetail> {
  const client = context.s3Files();
  const fileSystem = await client
    .send(new GetFileSystemCommand({ fileSystemId }))
    .catch((error: unknown) => {
      if (!isMalformedIdError(error, 'fileSystemId')) throw error;
      throw Object.assign(
        notFound('FileSystemNotFound', `The file system ${fileSystemId} doesn't exist.`),
        { cause: error },
      );
    });
  const [policy, synchronization, tags] = await Promise.all([
    nullWhenMissing(
      async () =>
        (await client.send(new GetFileSystemPolicyCommand({ fileSystemId }))).policy ?? null,
      isMissing,
    ),
    getSynchronization(context, fileSystemId),
    getTags(context, fileSystemId),
  ]);
  return {
    id: fileSystemId,
    arn: fileSystem.fileSystemArn ?? '',
    name: tags.Name ?? null,
    bucketName: bucketNameFromArn(fileSystem.bucket ?? ''),
    prefix: fileSystem.prefix ?? '',
    status: fileSystem.status ?? '',
    statusMessage: fileSystem.statusMessage ?? null,
    creationDate: toIso(fileSystem.creationTime),
    roleArn: fileSystem.roleArn ?? '',
    kmsKeyId: fileSystem.kmsKeyId ?? null,
    policy,
    synchronization: synchronization && {
      importRules: synchronization.importRules,
      expirationDays: synchronization.expirationDays,
    },
    tags,
  };
}

/**
 * Creates the file system with one access point and a mount target in each subnet, as the console
 * does. Once the file system exists, a failure of the others is a warning: the user can add them.
 */
export async function createFileSystem(
  context: S3AreaContext,
  { bucketName, prefix, roleArn, subnetIds, tags }: CreateFileSystemInput,
): Promise<CreatedFileSystem> {
  const { fileSystemId = '' } = await context.s3Files().send(
    new CreateFileSystemCommand({
      bucket: bucketArn(bucketName),
      prefix,
      roleArn,
      tags: toFileSystemTags(tags),
    }),
  );
  const results = await Promise.allSettled([
    createFileSystemAccessPoint(context, fileSystemId, {}),
    ...subnetIds.map((subnetId) => createMountTarget(context, fileSystemId, { subnetId })),
  ]);
  const warnings = results.flatMap((result) =>
    result.status === 'rejected'
      ? [result.reason instanceof Error ? result.reason.message : String(result.reason)]
      : [],
  );
  return { fileSystem: await getFileSystem(context, fileSystemId), warnings };
}

async function waitUntilNoMountTargets(
  context: S3AreaContext,
  fileSystemId: string,
): Promise<void> {
  for (let attempt = 0; attempt < MOUNT_TARGET_POLL_LIMIT; attempt += 1) {
    if ((await listMountTargets(context, fileSystemId)).length === 0) return;
    await sleep(MOUNT_TARGET_POLL_MS);
  }
  // The delete that follows then answers with the emulator's own "has mount targets"
}

/** Deletes the file system with its access points and mount targets. The bucket stays as it is. */
export async function deleteFileSystem(
  context: S3AreaContext,
  fileSystemId: string,
): Promise<void> {
  const [accessPoints, mountTargets] = await Promise.all([
    listFileSystemAccessPoints(context, fileSystemId),
    listMountTargets(context, fileSystemId),
  ]);
  await Promise.all([
    ...accessPoints.map(({ id }) => deleteFileSystemAccessPoint(context, id)),
    ...mountTargets.map(({ id }) => deleteMountTarget(context, id)),
  ]);
  await waitUntilNoMountTargets(context, fileSystemId);
  await context.s3Files().send(new DeleteFileSystemCommand({ fileSystemId }));
}

export async function putFileSystemPolicy(
  context: S3AreaContext,
  fileSystemId: string,
  policy: string,
): Promise<void> {
  await context.s3Files().send(new PutFileSystemPolicyCommand({ fileSystemId, policy }));
}

export async function deleteFileSystemPolicy(
  context: S3AreaContext,
  fileSystemId: string,
): Promise<void> {
  await context.s3Files().send(new DeleteFileSystemPolicyCommand({ fileSystemId }));
}

export async function setSynchronization(
  context: S3AreaContext,
  fileSystemId: string,
  { importRules, expirationDays }: Synchronization,
): Promise<void> {
  const current = await getSynchronization(context, fileSystemId);
  await context.s3Files().send(
    new PutSynchronizationConfigurationCommand({
      fileSystemId,
      // The first configuration takes no version, every later one the current version
      latestVersionNumber: current?.version,
      importDataRules: importRules,
      expirationDataRules: [{ daysAfterLastAccess: expirationDays }],
    }),
  );
}

export async function setFileSystemTags(
  context: S3AreaContext,
  resourceId: string,
  tags: TagMap,
): Promise<void> {
  const current = await getTags(context, resourceId);
  const tagKeys = Object.keys(current).filter((key) => !(key in tags));
  if (tagKeys.length > 0) {
    await context.s3Files().send(new UntagResourceCommand({ resourceId, tagKeys }));
  }
  const sdkTags = toFileSystemTags(tags);
  if (sdkTags) {
    await context.s3Files().send(new TagResourceCommand({ resourceId, tags: sdkTags }));
  }
}
