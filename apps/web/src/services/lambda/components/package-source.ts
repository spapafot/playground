/** A .zip package as the API takes it. */
export type PackageSource = { zipFile: string } | { s3Bucket: string; s3Key: string };

export type PackageOrigin = 'zip' | 's3';

/** The package fields of a form. */
export interface PackageDraft {
  origin: PackageOrigin;
  file: File | null;
  s3Uri: string;
}

export const EMPTY_PACKAGE: PackageDraft = { origin: 'zip', file: null, s3Uri: '' };

const BYTES_PER_MEBIBYTE = 1024 * 1024;
const MAX_UPLOAD_MEBIBYTES = 50;
const S3_OBJECT_URI_PATTERN = /^s3:\/\/([a-z0-9][a-z0-9.-]{1,61}[a-z0-9])\/(.+)$/;

export function validatePackage({ origin, file, s3Uri }: PackageDraft): string | undefined {
  if (origin === 's3') {
    return S3_OBJECT_URI_PATTERN.test(s3Uri)
      ? undefined
      : 'Enter the S3 URI of a .zip file, for example s3://my-bucket/code.zip.';
  }
  if (!file) return 'Choose a .zip file.';
  if (!file.name.toLowerCase().endsWith('.zip')) return 'The file must be a .zip file.';
  return file.size > MAX_UPLOAD_MEBIBYTES * BYTES_PER_MEBIBYTE
    ? `Files above ${MAX_UPLOAD_MEBIBYTES} MB must come from Amazon S3.`
    : undefined;
}

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // "data:<type>;base64,<content>"
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error(`The file ${file.name} couldn't be read.`));
    reader.readAsDataURL(file);
  });
}

/** Call only for a draft that validatePackage accepts. */
export async function toPackageSource({
  origin,
  file,
  s3Uri,
}: PackageDraft): Promise<PackageSource> {
  if (origin === 'zip' && file) return { zipFile: await readAsBase64(file) };
  const [, s3Bucket = '', s3Key = ''] = S3_OBJECT_URI_PATTERN.exec(s3Uri) ?? [];
  return { s3Bucket, s3Key };
}
