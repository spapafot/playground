import {
  CreateAccessPointCommand,
  DeleteAccessPointCommand,
  ListAccessPointsCommand,
} from '@aws-sdk/client-s3files';
import { collectPages, type TagMap } from '../shared/s3-area-common.js';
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
  return accessPoints.map(({ posixUser, rootDirectory, ...accessPoint }) => ({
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
    rootDirectory: rootDirectory?.path ? { path: rootDirectory.path } : null,
  }));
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
