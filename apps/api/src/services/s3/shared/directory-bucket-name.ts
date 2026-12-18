const DIRECTORY_BUCKET_SUFFIX = '--x-s3';

/** Directory bucket names end in "--<zone ID>--x-s3"; general purpose names can't. */
export function isDirectoryBucketName(name: string): boolean {
  return name.endsWith(DIRECTORY_BUCKET_SUFFIX);
}

export function directoryBucketName(baseName: string, zoneId: string): string {
  return `${baseName}--${zoneId}${DIRECTORY_BUCKET_SUFFIX}`;
}

/** "use1-az4" from "demo--use1-az4--x-s3". */
export function zoneIdOf(name: string): string {
  return name.slice(0, -DIRECTORY_BUCKET_SUFFIX.length).split('--').at(-1) ?? '';
}
