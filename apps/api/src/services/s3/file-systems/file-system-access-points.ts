import {
  CreateAccessPointCommand,
  DeleteAccessPointCommand,
  GetAccessPointCommand,
  ListAccessPointsCommand,
  type ListAccessPointsDescription,
} from '@aws-sdk/client-s3files';
import { collectPages, notFound, type TagMap } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import { toFileSystemTags } from './file-system-tags.js';

export interface PosixUser {
  uid: number;
  gid: number;
  secondaryGids?: number[];
}

export interface RootDirectory {
  path: string;
  /** Creates the directory with this owner when it doesn't exist. */
  creation?: { ownerUid: number; ownerGid: number; permissions: string };
}

export interface FileSystemAccessPoint {
  id: string;
  arn: string;
  name: string | null;
  status: string;
  posixUser: PosixUser | null;
  rootDirectory: RootDirectory | null;
}

/** What GetAccessPoint adds to the list. */
export interface FileSystemAccessPointDetail extends FileSystemAccessPoint {
  fileSystemId: string;
  ownerId: string | null;
  clientToken: string | null;
  tags: TagMap;
}

export interface CreateFileSystemAccessPointInput {
  posixUser?: PosixUser;
  rootDirectory?: RootDirectory;
  tags?: TagMap;
}

export async function listFileSystemAccessPoints(
  context: S3AreaContext,
  fileSystemId: string,
): Promise<FileSystemAccessPoint[]> {
  const accessPoints = await collectPages(async (nextToken) => {
    const page = await context
      .s3Files()
      .send(new ListAccessPointsCommand({ fileSystemId, nextToken }));
    return { items: page.accessPoints, nextToken: page.nextToken };
  });
  return accessPoints.map(toAccessPoint);
}

function toRootDirectory(
  rootDirectory: ListAccessPointsDescription['rootDirectory'],
): RootDirectory | null {
  if (!rootDirectory?.path) return null;
  const creation = rootDirectory.creationPermissions;
  return {
    path: rootDirectory.path,
    ...(creation
      ? {
          creation: {
            ownerUid: creation.ownerUid ?? 0,
            ownerGid: creation.ownerGid ?? 0,
            permissions: creation.permissions ?? '',
          },
        }
      : {}),
  };
}

function toAccessPoint({
  posixUser,
  rootDirectory,
  ...accessPoint
}: ListAccessPointsDescription): FileSystemAccessPoint {
  return {
    id: accessPoint.accessPointId ?? '',
    arn: accessPoint.accessPointArn ?? '',
    name: accessPoint.name ?? null,
    status: accessPoint.status ?? '',
    posixUser: posixUser
      ? {
          uid: posixUser.uid ?? 0,
          gid: posixUser.gid ?? 0,
          ...(posixUser.secondaryGids ? { secondaryGids: posixUser.secondaryGids } : {}),
        }
      : null,
    rootDirectory: toRootDirectory(rootDirectory),
  };
}

/**
 * S3 Files answers 400 for an ID that doesn't have the form of one, such as a mistyped URL.
 * The page shows that as a resource that doesn't exist.
 */
export function isMalformedIdError(error: unknown, member: string): boolean {
  return (
    error instanceof Error &&
    error.name === 'ValidationException' &&
    error.message.includes(`at '${member}'`)
  );
}

/** The path names the file system too, so an access point of another one is not found. */
export async function getFileSystemAccessPoint(
  context: S3AreaContext,
  fileSystemId: string,
  accessPointId: string,
): Promise<FileSystemAccessPointDetail> {
  const missing = (cause?: unknown) =>
    Object.assign(
      notFound(
        'AccessPointNotFound',
        `The file system ${fileSystemId} has no access point ${accessPointId}.`,
      ),
      { cause },
    );
  const response = await context
    .s3Files()
    .send(new GetAccessPointCommand({ accessPointId }))
    .catch((error: unknown) => {
      throw isMalformedIdError(error, 'accessPointId') ? missing(error) : error;
    });
  if (response.fileSystemId !== fileSystemId) throw missing();
  return {
    ...toAccessPoint(response),
    fileSystemId,
    ownerId: response.ownerId ?? null,
    clientToken: response.clientToken ?? null,
    tags: Object.fromEntries((response.tags ?? []).map(({ key, value }) => [key, value ?? ''])),
  };
}

export async function createFileSystemAccessPoint(
  context: S3AreaContext,
  fileSystemId: string,
  { posixUser, rootDirectory, tags }: CreateFileSystemAccessPointInput,
): Promise<{ id: string }> {
  const response = await context.s3Files().send(
    new CreateAccessPointCommand({
      fileSystemId,
      posixUser,
      rootDirectory: rootDirectory && {
        path: rootDirectory.path,
        creationPermissions: rootDirectory.creation,
      },
      tags: toFileSystemTags(tags),
    }),
  );
  return { id: response.accessPointId ?? '' };
}

export async function deleteFileSystemAccessPoint(
  context: S3AreaContext,
  accessPointId: string,
): Promise<void> {
  await context.s3Files().send(new DeleteAccessPointCommand({ accessPointId }));
}
