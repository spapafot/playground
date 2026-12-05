import type { SelectedFile } from './upload-items';

function readFile(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

function readEntryBatch(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject));
}

async function readDirectoryEntries(directory: FileSystemDirectoryEntry) {
  const reader = directory.createReader();
  const entries: FileSystemEntry[] = [];
  // readEntries returns the directory in batches and signals the end with an empty one.
  for (;;) {
    const batch = await readEntryBatch(reader);
    if (batch.length === 0) {
      return entries;
    }
    entries.push(...batch);
  }
}

async function readEntryFiles(entry: FileSystemEntry): Promise<SelectedFile[]> {
  if (entry.isFile) {
    const file = await readFile(entry as FileSystemFileEntry);
    return [{ file, relativePath: entry.fullPath }];
  }
  const children = await readDirectoryEntries(entry as FileSystemDirectoryEntry);
  const nestedFiles = await Promise.all(children.map(readEntryFiles));
  return nestedFiles.flat();
}

/** Reads the files of a drop, walking into dropped folders. */
export async function readDroppedFiles(dataTransfer: DataTransfer): Promise<SelectedFile[]> {
  // The entries must be taken before the first await: the browser clears the drop data after
  // the event handler returns.
  const entries = Array.from(dataTransfer.items ?? [])
    .map((item) => item.webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is FileSystemEntry => entry !== null);
  if (entries.length === 0) {
    return Array.from(dataTransfer.files).map((file) => ({ file, relativePath: file.name }));
  }
  const files = await Promise.all(entries.map(readEntryFiles));
  return files.flat();
}

/** Files of a file input; a folder input reports each file's path inside the folder. */
export function readInputFiles(input: HTMLInputElement): SelectedFile[] {
  return Array.from(input.files ?? []).map((file) => ({
    file,
    relativePath: file.webkitRelativePath || file.name,
  }));
}
