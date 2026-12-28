import { isDeepStrictEqual } from 'node:util';
import type { FilesystemConfiguration } from '@aws-sdk/client-bedrock-agentcore-control';
import { z } from 'zod';

const FILE_SYSTEM_TYPES = [
  'SESSION_STORAGE',
  'S3_BUCKET',
  'S3_FILES',
  'EFS',
  'CAPACITY_PROVIDER_VOLUME',
] as const;
type FileSystemType = (typeof FILE_SYSTEM_TYPES)[number];

const MAX_FILE_SYSTEMS = 5;
/** AWS's limits by type. The emulator does not check them. */
const MAX_BY_TYPE: Partial<Record<FileSystemType, number>> = {
  SESSION_STORAGE: 1,
  S3_FILES: 2,
  EFS: 2,
};
const MOUNT_PATH_PATTERN = /^\/mnt\/[a-zA-Z0-9._-]+\/?$/;

const fileSystemSchema = z
  .object({
    type: z.enum(FILE_SYSTEM_TYPES),
    mountPath: z.string().regex(MOUNT_PATH_PATTERN, 'Expected a path such as /mnt/data'),
    /** The bucket, the ARN of the access point or the name of the volume. */
    source: z.string().min(1).nullable().default(null),
    /** Of an S3 bucket: only the objects under it are mounted. */
    prefix: z.string().min(1).nullable().default(null),
  })
  .refine(({ type, source }) => (type === 'SESSION_STORAGE') === (source === null), {
    message: 'Every type except session storage needs a source',
    path: ['source'],
  });

export type FileSystemDto = z.infer<typeof fileSystemSchema>;

function isWithinTypeLimits(fileSystems: readonly FileSystemDto[]): boolean {
  return Object.entries(MAX_BY_TYPE).every(
    ([type, limit]) => fileSystems.filter((fileSystem) => fileSystem.type === type).length <= limit,
  );
}

function hasUniqueMountPaths(fileSystems: readonly FileSystemDto[]): boolean {
  const paths = fileSystems.map(({ mountPath }) => mountPath.replace(/\/$/, ''));
  return new Set(paths).size === paths.length;
}

export const fileSystemsSchema = z
  .array(fileSystemSchema)
  .max(MAX_FILE_SYSTEMS)
  .refine(isWithinTypeLimits, 'At most 1 session storage, 2 S3 Files and 2 EFS mounts')
  .refine(hasUniqueMountPaths, 'Each file system needs its own mount path');

/** Null for a type that is newer than this SDK. */
function toFileSystemDto(configuration: FilesystemConfiguration): FileSystemDto | null {
  const { sessionStorage, s3BucketMount, s3FilesAccessPoint, efsAccessPoint } = configuration;
  const { capacityProviderVolume } = configuration;
  if (sessionStorage) {
    const { mountPath = '' } = sessionStorage;
    return { type: 'SESSION_STORAGE', mountPath, source: null, prefix: null };
  }
  if (s3BucketMount) {
    const { mountPath = '', bucket = '', prefix = null } = s3BucketMount;
    return { type: 'S3_BUCKET', mountPath, source: bucket, prefix };
  }
  if (s3FilesAccessPoint) {
    const { mountPath = '', accessPointArn = '' } = s3FilesAccessPoint;
    return { type: 'S3_FILES', mountPath, source: accessPointArn, prefix: null };
  }
  if (efsAccessPoint) {
    const { mountPath = '', accessPointArn = '' } = efsAccessPoint;
    return { type: 'EFS', mountPath, source: accessPointArn, prefix: null };
  }
  if (capacityProviderVolume) {
    const { mountPath = '', volumeName = '' } = capacityProviderVolume;
    return { type: 'CAPACITY_PROVIDER_VOLUME', mountPath, source: volumeName, prefix: null };
  }
  return null;
}

export function toFileSystemDtos(
  configurations: readonly FilesystemConfiguration[] | undefined,
): FileSystemDto[] {
  return (configurations ?? []).flatMap((configuration) => toFileSystemDto(configuration) ?? []);
}

function toConfiguration({
  type,
  mountPath,
  source,
  prefix,
}: FileSystemDto): FilesystemConfiguration {
  switch (type) {
    case 'SESSION_STORAGE':
      return { sessionStorage: { mountPath } };
    case 'S3_BUCKET':
      return { s3BucketMount: { mountPath, bucket: source ?? '', prefix: prefix ?? undefined } };
    case 'S3_FILES':
      return { s3FilesAccessPoint: { mountPath, accessPointArn: source ?? '' } };
    case 'EFS':
      return { efsAccessPoint: { mountPath, accessPointArn: source ?? '' } };
    case 'CAPACITY_PROVIDER_VOLUME':
      return { capacityProviderVolume: { mountPath, volumeName: source ?? '' } };
  }
}

/**
 * A stored file system that nobody changed goes back as it is, with the owner and the Region of
 * its bucket. One of an unknown type is kept too, because a form cannot show it.
 */
export function toFileSystemConfigurations(
  fileSystems: readonly FileSystemDto[],
  stored: readonly FilesystemConfiguration[] = [],
): FilesystemConfiguration[] | undefined {
  const configurations = fileSystems.map(
    (fileSystem) =>
      stored.find((entry) => isDeepStrictEqual(toFileSystemDto(entry), fileSystem)) ??
      toConfiguration(fileSystem),
  );
  const all = [...configurations, ...stored.filter((entry) => toFileSystemDto(entry) === null)];
  return all.length > 0 ? all : undefined;
}
