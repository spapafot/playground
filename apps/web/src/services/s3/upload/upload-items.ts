import { formatBytes, formatFileCount, formatPercentage } from '../s3-format';

const PATH_DELIMITER = '/';

export type UploadStatus = 'pending' | 'in-progress' | 'succeeded' | 'failed';

/** A file as the browser hands it over, with its path inside a chosen or dropped folder. */
export interface SelectedFile {
  file: File;
  /** For example "photos/2026/cat.jpg"; just the file name outside a folder. */
  relativePath: string;
}

export interface UploadItem {
  /** The relative path, so adding the same file twice replaces it instead of duplicating it. */
  id: string;
  file: File;
  name: string;
  /** Relative folder with a trailing slash, for example "photos/2026/"; empty for none. */
  folder: string;
}

export interface UploadEntry {
  item: UploadItem;
  status: UploadStatus;
  errorMessage: string | null;
}

export interface UploadSummary {
  totalCount: number;
  totalBytes: number;
  succeededCount: number;
  succeededBytes: number;
  failedCount: number;
  failedBytes: number;
  completedCount: number;
}

export function createUploadItem({ file, relativePath }: SelectedFile): UploadItem {
  const path = relativePath.replace(/^\/+/, '') || file.name;
  const folderEnd = path.lastIndexOf(PATH_DELIMITER) + 1;
  return { id: path, file, name: path.slice(folderEnd), folder: path.slice(0, folderEnd) };
}

/** Appends new items; an item with the same relative path replaces the earlier one. */
export function mergeUploadItems(current: UploadItem[], added: UploadItem[]): UploadItem[] {
  const addedIds = new Set(added.map((item) => item.id));
  return [...current.filter((item) => !addedIds.has(item.id)), ...added];
}

export function buildObjectKey(prefix: string, item: UploadItem): string {
  return `${prefix}${item.folder}${item.name}`;
}

export function sumFileSizes(items: UploadItem[]): number {
  return items.reduce((total, item) => total + item.file.size, 0);
}

/** Table counter in the console style: "(1 total, 365.7 KB)". */
export function formatItemsCounter(items: UploadItem[]): string {
  return `(${items.length} total, ${formatBytes(sumFileSizes(items))})`;
}

export function summarizeUploads(entries: UploadEntry[]): UploadSummary {
  const succeeded = entries.filter((entry) => entry.status === 'succeeded');
  const failed = entries.filter((entry) => entry.status === 'failed');
  return {
    totalCount: entries.length,
    totalBytes: sumFileSizes(entries.map((entry) => entry.item)),
    succeededCount: succeeded.length,
    succeededBytes: sumFileSizes(succeeded.map((entry) => entry.item)),
    failedCount: failed.length,
    failedBytes: sumFileSizes(failed.map((entry) => entry.item)),
    completedCount: succeeded.length + failed.length,
  };
}

/** Summary value in the console style: "1 file, 365.7 KB (100.00%)". */
export function formatUploadShare(count: number, bytes: number, summary: UploadSummary): string {
  // Empty files carry no bytes, so their share is counted in files instead.
  const percentage =
    summary.totalBytes > 0
      ? formatPercentage(bytes, summary.totalBytes)
      : formatPercentage(count, summary.totalCount);
  return `${formatFileCount(count)}, ${formatBytes(bytes)} (${percentage})`;
}
