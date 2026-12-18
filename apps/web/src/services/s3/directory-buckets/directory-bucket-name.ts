import {
  RESERVED_BUCKET_PREFIXES,
  reservedAffixError,
} from '../create-bucket/bucket-name-validation';

const DIRECTORY_BUCKET_SUFFIX = '--x-s3';
const BASE_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{1,45}[a-z0-9]$/;

/** Directory bucket names end in "--<zone ID>--x-s3"; general purpose names can't. */
export function isDirectoryBucketName(name: string): boolean {
  return name.endsWith(DIRECTORY_BUCKET_SUFFIX);
}

/** "use1-az4" of "logs--use1-az4--x-s3": the Availability Zone that holds the bucket. */
export function directoryBucketZoneId(name: string): string | undefined {
  if (!isDirectoryBucketName(name)) return undefined;
  const withoutSuffix = name.slice(0, -DIRECTORY_BUCKET_SUFFIX.length);
  const separator = withoutSuffix.lastIndexOf('--');
  const zoneId = separator < 0 ? '' : withoutSuffix.slice(separator + '--'.length);
  return zoneId || undefined;
}

/** "--use1-az4--x-s3", which S3 puts behind the name the user chose. */
export function directoryBucketSuffix(availabilityZoneId: string): string {
  return `--${availabilityZoneId}${DIRECTORY_BUCKET_SUFFIX}`;
}

export function baseNameError(baseName: string): string | undefined {
  if (!baseName) return 'Enter a bucket name.';
  if (!BASE_NAME_PATTERN.test(baseName)) {
    return (
      'Use 3 to 47 lowercase letters, numbers and hyphens. The name must begin and end with a ' +
      'letter or a number.'
    );
  }
  // The name always ends with the zone suffix, so only the prefixes can be reserved
  const reserved = reservedAffixError('Bucket name', baseName, {
    prefixes: RESERVED_BUCKET_PREFIXES,
    suffixes: [],
  });
  return reserved ?? undefined;
}
