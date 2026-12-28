import type { FieldTexts } from '../../../../utils/edited-form';
import type { FileSystem, FileSystemType } from '../runtime-types';

export const MAX_FILE_SYSTEMS = 5;
export const FILE_SYSTEM_LIMITS =
  'You can add up to 5 filesystem mounts in total, with at most 5 S3 bucket mounts, 2 S3 Files mounts, 2 EFS mounts, 1 managed session storage.';
export const MOUNT_ROOT = '/mnt/';
export const MAX_MOUNT_FOLDER_LENGTH = 195;
const MAX_BY_TYPE: Partial<Record<FileSystemType, number>> = {
  SESSION_STORAGE: 1,
  S3_FILES: 2,
  EFS: 2,
};

const TYPE_LABELS: Record<FileSystemType, string> = {
  SESSION_STORAGE: 'Managed session storage',
  S3_BUCKET: 'S3 bucket',
  S3_FILES: 'S3 files',
  EFS: 'Elastic File System (EFS)',
  CAPACITY_PROVIDER_VOLUME: 'Capacity provider volume',
};

const MOUNT_PATH_PATTERN = /^\/mnt\/[a-zA-Z0-9._-]+\/?$/;
const BUCKET_PATTERN = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const PREFIX_PATTERN = /^[a-zA-Z0-9{][a-zA-Z0-9!_.*'()/{}-]*$/;
const ACCESS_POINT_PATTERNS: Partial<Record<FileSystemType, RegExp>> = {
  S3_FILES:
    /^arn:aws[-a-z]*:s3files:[0-9a-z-:]+:file-system\/fs-[0-9a-f]{17,40}\/access-point\/fsap-[0-9a-f]{17,40}$/,
  EFS: /^arn:aws[-a-z]*:elasticfilesystem:[0-9a-z-:]+:access-point\/fsap-[0-9a-f]{8,40}$/,
};

export function formatFileSystemType(type: FileSystemType): string {
  return TYPE_LABELS[type] ?? type;
}

/** The bucket with its prefix, the access point or the volume. Empty for session storage. */
export function formatFileSystemSource({ type, source, prefix }: FileSystem): string {
  if (type === 'S3_BUCKET') return `s3://${source ?? ''}/${prefix ?? ''}`;
  return source ?? '';
}

export interface FileSystemErrors {
  type: string | null;
  mountPath: string | null;
  source: string | null;
  prefix: string | null;
}

function withoutSlash(path: string): string {
  return path.replace(/\/$/, '');
}

function mountPathError(path: string, others: readonly FileSystem[]): string | null {
  if (path.length > MOUNT_ROOT.length + MAX_MOUNT_FOLDER_LENGTH) return 'Use up to 195 characters.';
  if (!MOUNT_PATH_PATTERN.test(path)) return 'Enter the name of one folder, such as data.';
  const isTaken = others.some((other) => withoutSlash(other.mountPath) === withoutSlash(path));
  return isTaken ? 'Another file system has this mount path.' : null;
}

function sourceError({ type, source }: FileSystem): string | null {
  if (type === 'S3_BUCKET') return BUCKET_PATTERN.test(source ?? '') ? null : 'Choose a bucket.';
  const pattern = ACCESS_POINT_PATTERNS[type];
  return !pattern || pattern.test(source ?? '') ? null : 'Enter the ARN of an access point.';
}

export function validateFileSystem(
  fileSystem: FileSystem,
  others: readonly FileSystem[],
): FileSystemErrors {
  const { type, mountPath, prefix } = fileSystem;
  const limit = MAX_BY_TYPE[type];
  const count = others.filter((other) => other.type === type).length;
  return {
    type:
      limit !== undefined && count >= limit
        ? `An agent can have ${limit} of this type: ${formatFileSystemType(type)}.`
        : null,
    mountPath: mountPathError(mountPath, others),
    source: sourceError(fileSystem),
    prefix:
      prefix && !PREFIX_PATTERN.test(prefix)
        ? "Start with a letter, a number or {. Use letters, numbers and ! _ . * ' ( ) / { } -"
        : null,
  };
}

export function describeFileSystems(fileSystems: readonly FileSystem[]): FieldTexts {
  return Object.fromEntries(
    fileSystems.map((fileSystem) => [
      `File system ${fileSystem.mountPath}`,
      [formatFileSystemType(fileSystem.type), formatFileSystemSource(fileSystem)]
        .filter(Boolean)
        .join(', '),
    ]),
  );
}
