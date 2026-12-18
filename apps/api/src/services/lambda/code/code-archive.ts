import { strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

const BYTES_PER_MEBIBYTE = 1024 * 1024;
/** Larger deployment packages are not downloaded for the code editor. */
export const MAX_ARCHIVE_BYTES = 10 * BYTES_PER_MEBIBYTE;
/** A text file above this size is listed but not opened in the editor. */
export const MAX_TEXT_FILE_BYTES = BYTES_PER_MEBIBYTE;
/** Keeps the JSON answer for one function within a size the browser editor handles well. */
export const MAX_TOTAL_TEXT_BYTES = 4 * BYTES_PER_MEBIBYTE;
const NUL_CHARACTER = '\u0000';
const DIRECTORY_SUFFIX = '/';

export interface CodeFile {
  path: string;
  content: string;
  /** Size in bytes, as stored in the archive. */
  size: number;
}

export type OmittedFileReason = 'binary' | 'too-large';

export interface OmittedFile {
  path: string;
  size: number;
  reason: OmittedFileReason;
}

export interface ArchiveContents {
  /** Text files the editor can open, sorted by path. */
  files: CodeFile[];
  /** Files kept in the archive but not shown: binary ones and text files over the limits. */
  omittedFiles: OmittedFile[];
}

export interface FileChange {
  path: string;
  content: string;
}

export interface FileRename {
  from: string;
  to: string;
}

/** What the code editor changed since the package was loaded. */
export interface CodeChanges {
  files: FileChange[];
  renamedPaths: FileRename[];
  deletedPaths: string[];
}

const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

function decodeText(bytes: Uint8Array): string | null {
  try {
    const text = utf8Decoder.decode(bytes);
    return text.includes(NUL_CHARACTER) ? null : text;
  } catch {
    return null;
  }
}

/** Lists the archive's files, decoding the text ones up to the size limits. */
export function readArchive(archive: Uint8Array): ArchiveContents {
  const entries = unzipSync(archive);
  const files: CodeFile[] = [];
  const omittedFiles: OmittedFile[] = [];
  let totalTextBytes = 0;

  const fileEntries = Object.entries(entries)
    .filter(([path]) => !path.endsWith(DIRECTORY_SUFFIX))
    .sort(([left], [right]) => left.localeCompare(right));
  for (const [path, bytes] of fileEntries) {
    const size = bytes.byteLength;
    const content = decodeText(bytes);
    if (content === null) {
      omittedFiles.push({ path, size, reason: 'binary' });
      continue;
    }
    if (size > MAX_TEXT_FILE_BYTES || totalTextBytes + size > MAX_TOTAL_TEXT_BYTES) {
      omittedFiles.push({ path, size, reason: 'too-large' });
      continue;
    }
    totalTextBytes += size;
    files.push({ path, content, size });
  }
  return { files, omittedFiles };
}

/** Builds a deployment package from text files, for example the default code of a new function. */
export function buildArchive(files: FileChange[]): Uint8Array {
  const entries: Zippable = {};
  for (const file of files) {
    entries[file.path] = strToU8(file.content);
  }
  return zipSync(entries);
}

/**
 * Writes the changes into a copy of the archive. Every other entry, binary files and files the
 * editor did not show included, is kept as it was.
 */
export function applyChanges(archive: Uint8Array, changes: CodeChanges): Uint8Array {
  const source = unzipSync(archive);
  const removedPaths = new Set([
    ...changes.deletedPaths,
    ...changes.renamedPaths.map(({ from }) => from),
  ]);
  const entries: Zippable = Object.fromEntries(
    Object.entries(source).filter(([path]) => !removedPaths.has(path)),
  );
  for (const { from, to } of changes.renamedPaths) {
    const content = source[from];
    if (content) entries[to] = content;
  }
  for (const { path, content } of changes.files) {
    entries[path] = strToU8(content);
  }
  return zipSync(entries);
}
