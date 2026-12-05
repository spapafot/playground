import type { FileHandle } from 'node:fs/promises';

const BLOCK_SIZE = 512;
const NAME_OFFSET = 0;
const NAME_LENGTH = 100;
const SIZE_OFFSET = 124;
const SIZE_LENGTH = 12;
const TYPE_OFFSET = 156;
const MAGIC_OFFSET = 257;
const MAGIC = 'ustar';
const PREFIX_OFFSET = 345;
const PREFIX_LENGTH = 155;
const OCTAL_RADIX = 8;
// GNU tar stores sizes of 8 GiB and more as big-endian binary, flagged by the high bit
const BINARY_SIZE_FLAG = 0x80;
const BYTE_RADIX = 256;
/** Pax and GNU long-name headers are small; anything larger is not a header we can trust. */
const MAX_META_ENTRY_SIZE = 1024 * 1024;

const REGULAR_FILE_TYPES = new Set(['0', '\0', '7']);
const PAX_HEADER_TYPE = 'x';
const PAX_GLOBAL_HEADER_TYPE = 'g';
const GNU_LONG_NAME_TYPE = 'L';

export interface TarEntry {
  name: string;
  /** Byte offset of the entry's content in the archive. */
  offset: number;
  size: number;
}

export class InvalidTarArchiveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidTarArchiveError';
  }
}

function readText(block: Buffer, offset: number, length: number): string {
  const field = block.subarray(offset, offset + length);
  const end = field.indexOf(0);
  return field.subarray(0, end === -1 ? field.length : end).toString('utf8');
}

function readSize(block: Buffer): number {
  const field = block.subarray(SIZE_OFFSET, SIZE_OFFSET + SIZE_LENGTH);
  if ((field[0] ?? 0) & BINARY_SIZE_FLAG) {
    let size = (field[0] ?? 0) & ~BINARY_SIZE_FLAG;
    for (const byte of field.subarray(1)) size = size * BYTE_RADIX + byte;
    return size;
  }
  const text = readText(block, SIZE_OFFSET, SIZE_LENGTH).trim();
  if (!/^[0-7]*$/.test(text)) {
    throw new InvalidTarArchiveError('The file is not a tar archive.');
  }
  return text === '' ? 0 : parseInt(text, OCTAL_RADIX);
}

/** The "path" record of a pax header ("<length> path=<name>\n" records). */
function paxPath(content: Buffer): string | undefined {
  for (const record of content.toString('utf8').split('\n')) {
    const match = /^\d+ path=(.*)$/.exec(record);
    if (match) return match[1];
  }
  return undefined;
}

function normalizeName(name: string): string {
  return name.replace(/^\.\//, '');
}

function paddedSize(size: number): number {
  return Math.ceil(size / BLOCK_SIZE) * BLOCK_SIZE;
}

/**
 * Lists the regular files of a tar archive by name, without reading their content. Handles the
 * ustar prefix field, pax path records and GNU long names, which is what `docker save` and the
 * common tar tools write.
 */
export async function readTarIndex(file: FileHandle): Promise<Map<string, TarEntry>> {
  const { size: archiveSize } = await file.stat();
  const entries = new Map<string, TarEntry>();
  const header = Buffer.alloc(BLOCK_SIZE);
  let position = 0;
  let pendingName: string | undefined;

  while (position + BLOCK_SIZE <= archiveSize) {
    await file.read(header, 0, BLOCK_SIZE, position);
    // Two zero blocks end the archive; one is enough to stop reading
    if (header.every((byte) => byte === 0)) break;
    if (position === 0 && readText(header, MAGIC_OFFSET, MAGIC.length) !== MAGIC) {
      throw new InvalidTarArchiveError('The file is not a tar archive.');
    }

    const size = readSize(header);
    const type = String.fromCharCode(header[TYPE_OFFSET] ?? 0);
    const contentOffset = position + BLOCK_SIZE;
    if (contentOffset + size > archiveSize) {
      throw new InvalidTarArchiveError('The tar archive is truncated.');
    }

    if (type === PAX_HEADER_TYPE || type === GNU_LONG_NAME_TYPE) {
      if (size > MAX_META_ENTRY_SIZE) {
        throw new InvalidTarArchiveError('The tar archive has an oversized header.');
      }
      const content = Buffer.alloc(size);
      await file.read(content, 0, size, contentOffset);
      pendingName =
        type === GNU_LONG_NAME_TYPE ? readText(content, 0, content.length) : paxPath(content);
    } else if (type !== PAX_GLOBAL_HEADER_TYPE) {
      const prefix = readText(header, PREFIX_OFFSET, PREFIX_LENGTH);
      const shortName = readText(header, NAME_OFFSET, NAME_LENGTH);
      const name = normalizeName(pendingName ?? (prefix ? `${prefix}/${shortName}` : shortName));
      pendingName = undefined;
      if (REGULAR_FILE_TYPES.has(type)) {
        entries.set(name, { name, offset: contentOffset, size });
      }
    }

    position = contentOffset + paddedSize(size);
  }

  return entries;
}

/** Reads one entry's content into memory; only for the small JSON files of an archive. */
export async function readTarEntry(file: FileHandle, entry: TarEntry): Promise<Buffer> {
  const content = Buffer.alloc(entry.size);
  await file.read(content, 0, entry.size, entry.offset);
  return content;
}
