import { DEFAULT_REGION, EMPTY_VALUE } from '../../config';
import type { EncryptionType, ObjectListing, ObjectRow } from './s3-types';

const BYTES_PER_UNIT = 1024;
const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];
const SIZE_FRACTION_DIGITS = 1;
const PERCENT = 100;
const PERCENT_FRACTION_DIGITS = 2;
const FOLDER_DELIMITER = '/';
const DEFAULT_STORAGE_CLASS = 'STANDARD';

const STORAGE_CLASS_NAMES: Record<string, string> = {
  STANDARD: 'Standard',
  STANDARD_IA: 'Standard-IA',
  ONEZONE_IA: 'One Zone-IA',
  INTELLIGENT_TIERING: 'Intelligent-Tiering',
  GLACIER: 'Glacier Flexible Retrieval',
  GLACIER_IR: 'Glacier Instant Retrieval',
  DEEP_ARCHIVE: 'Glacier Deep Archive',
  REDUCED_REDUNDANCY: 'Reduced redundancy',
  EXPRESS_ONEZONE: 'Express One Zone',
};

const ENCRYPTION_TYPE_NAMES: Record<EncryptionType, string> = {
  AES256: 'Server-side encryption with Amazon S3 managed keys (SSE-S3)',
  'aws:kms': 'Server-side encryption with AWS Key Management Service keys (SSE-KMS)',
  'aws:kms:dsse':
    'Dual-layer server-side encryption with AWS Key Management Service keys (DSSE-KMS)',
};

const OWNERSHIP_NAMES: Record<string, string> = {
  BucketOwnerEnforced: 'Bucket owner enforced',
  BucketOwnerPreferred: 'Bucket owner preferred',
  ObjectWriter: 'Object writer',
};

/** Formats like the reference console: "0 B", "17.0 B", "2.2 KB", "365.7 KB". */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return `0 ${SIZE_UNITS[0]}`;
  }
  const lastUnitIndex = SIZE_UNITS.length - 1;
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(BYTES_PER_UNIT)), lastUnitIndex);
  const value = bytes / BYTES_PER_UNIT ** unitIndex;
  return `${value.toFixed(SIZE_FRACTION_DIGITS)} ${SIZE_UNITS[unitIndex]}`;
}

/** Last path segment of a key: "docs/hello.txt" -> "hello.txt", "docs/img/" -> "img/". */
export function getObjectName(key: string): string {
  const isFolder = key.endsWith(FOLDER_DELIMITER);
  const path = isFolder ? key.slice(0, -FOLDER_DELIMITER.length) : key;
  const name = path.slice(path.lastIndexOf(FOLDER_DELIMITER) + 1);
  return isFolder ? `${name}${FOLDER_DELIMITER}` : name;
}

/** Folder that holds a key: "docs/img/logo.png" -> "docs/img/", "logo.png" -> "". */
export function getParentPrefix(key: string): string {
  const path = key.endsWith(FOLDER_DELIMITER) ? key.slice(0, -FOLDER_DELIMITER.length) : key;
  return path.slice(0, path.lastIndexOf(FOLDER_DELIMITER) + 1);
}

/** The console's "Type" column: the file extension, or "-" when the name has none. */
export function formatObjectType(key: string): string {
  const name = getObjectName(key);
  const dotIndex = name.lastIndexOf('.');
  const hasExtension = dotIndex > 0 && dotIndex < name.length - 1;
  return hasExtension ? name.slice(dotIndex + 1) : EMPTY_VALUE;
}

export function formatStorageClass(storageClass: string | null | undefined): string {
  const code = storageClass || DEFAULT_STORAGE_CLASS;
  return STORAGE_CLASS_NAMES[code] ?? code;
}

export function formatEncryptionType(type: string | null | undefined): string {
  if (!type) {
    return ENCRYPTION_TYPE_NAMES.AES256;
  }
  return ENCRYPTION_TYPE_NAMES[type as EncryptionType] ?? type;
}

export function formatOwnership(ownership: string): string {
  return OWNERSHIP_NAMES[ownership] ?? ownership;
}

export function buildS3Uri(bucketName: string, key = ''): string {
  return `s3://${bucketName}/${key}`;
}

export function buildObjectArn(bucketName: string, key: string): string {
  return `arn:aws:s3:::${bucketName}/${key}`;
}

/** Display and copy only: the emulator does not serve this host name. */
export function buildObjectUrl(bucketName: string, key: string): string {
  const encodedKey = key.split(FOLDER_DELIMITER).map(encodeURIComponent).join(FOLDER_DELIMITER);
  return `https://${bucketName}.s3.${DEFAULT_REGION}.amazonaws.com/${encodedKey}`;
}

export interface FolderCrumb {
  /** Folder name with its trailing slash, for example "uploads/". */
  name: string;
  /** Full prefix up to and including this folder. */
  prefix: string;
}

/** "a/b/" -> [{ name: "a/", prefix: "a/" }, { name: "b/", prefix: "a/b/" }]. */
export function splitPrefixIntoFolders(prefix: string): FolderCrumb[] {
  const folderNames = prefix.split(FOLDER_DELIMITER).slice(0, -1);
  return folderNames.map((folderName, index) => ({
    name: `${folderName}${FOLDER_DELIMITER}`,
    prefix: `${folderNames.slice(0, index + 1).join(FOLDER_DELIMITER)}${FOLDER_DELIMITER}`,
  }));
}

export function formatFileCount(count: number): string {
  return `${count} ${count === 1 ? 'file' : 'files'}`;
}

/** Share of a total as the console prints it: "100.00%", or "0%" for nothing. */
export function formatPercentage(part: number, total: number): string {
  if (part <= 0 || total <= 0) {
    return '0%';
  }
  return `${((part / total) * PERCENT).toFixed(PERCENT_FRACTION_DIGITS)}%`;
}

/** Locale-aware, as the console sorts: "_next/", "404.html", "404/", "chat/", "index.html". */
export function compareObjectNames(first: { name: string }, second: { name: string }): number {
  return first.name.localeCompare(second.name);
}

/** Turns a listing into table rows named relative to the listed folder. */
export function toObjectRows(listing: ObjectListing, prefix: string): ObjectRow[] {
  const folderRows: ObjectRow[] = listing.folders.map((folder) => ({
    kind: 'folder',
    key: folder.prefix,
    name: folder.prefix.slice(prefix.length),
  }));
  const fileRows: ObjectRow[] = listing.objects
    // The zero-byte marker object of the listed folder is the folder itself, not a file in it.
    .filter((object) => object.key !== prefix)
    .map((object) => ({
      kind: 'file',
      key: object.key,
      name: object.key.slice(prefix.length),
      size: object.size,
      lastModified: object.lastModified,
      storageClass: object.storageClass,
    }));
  return [...folderRows, ...fileRows];
}
