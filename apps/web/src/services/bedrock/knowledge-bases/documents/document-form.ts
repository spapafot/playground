import { type ApiError } from '../../../../api/client';
import { encodeBase64 } from '../../base64';
import { isS3Uri } from '../../components/s3-location';
import type { NewDocument } from '../knowledge-bases-types';

/** The console takes up to 10 documents at a time. */
export const MAX_NEW_DOCUMENTS = 10;
const MAX_ID_LENGTH = 100;
const ID_PATTERN = /^[\w-]+$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const BASE64_GROUP_LENGTH = 4;
const MEGABYTE = 1024 * 1024;
const MAX_DOCUMENT_SIZE = 5 * MEGABYTE;
/** The emulator takes requests of up to 16 MB, in which the content of a file grows by a third. */
export const MAX_TOTAL_MEGABYTES = 11;
const NO_FILE_CODE = 'NoSuchDocumentFile';
const TEXT_MIME_TYPE = 'text/plain';

/** By the end of the file name: a browser knows no type for some of these files. */
const MIME_TYPES: Record<string, string> = {
  txt: TEXT_MIME_TYPE,
  md: TEXT_MIME_TYPE,
  html: 'text/html',
  htm: 'text/html',
  csv: 'text/csv',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
export const ACCEPTED_FILES = Object.keys(MIME_TYPES)
  .map((extension) => `.${extension}`)
  .join(',');

/** The media types that a Base64-encoded document can have. */
export const BASE64_MIME_TYPES = [...new Set(Object.values(MIME_TYPES))];

export type InlineFormat = 'TEXT' | 'BASE64';

/** Where the form takes the documents from. */
export type DocumentOrigin = 'DIRECT' | 'S3';

export interface DocumentDraft {
  /** Identifies the fields of this document while others are added and removed. */
  key: number;
  id: string;
  input: 'UPLOAD' | 'INLINE';
  file: File | null;
  format: InlineFormat;
  text: string;
  base64: string;
  /** The media type of the Base64-encoded content. */
  base64MimeType: string;
  s3Uri: string;
}

export interface DocumentErrors {
  id?: string;
  file?: string;
  text?: string;
  base64?: string;
  s3Uri?: string;
}

export interface DocumentFormKind {
  origin: DocumentOrigin;
  /** A document of an Amazon S3 data source has no identifier but its URI. */
  hasIds: boolean;
}

export function emptyDocument(key: number): DocumentDraft {
  return {
    key,
    id: '',
    input: 'UPLOAD',
    file: null,
    format: 'TEXT',
    text: '',
    base64: '',
    base64MimeType: TEXT_MIME_TYPE,
    s3Uri: '',
  };
}

export function documentId(draft: DocumentDraft, { hasIds }: DocumentFormKind): string {
  return hasIds ? draft.id.trim() : draft.s3Uri.trim();
}

function mimeTypeOf(fileName: string): string | undefined {
  const extension = fileName.split('.').at(-1)?.toLowerCase() ?? '';
  return MIME_TYPES[extension];
}

function validateId(id: string, isTaken: boolean): string | undefined {
  if (!id) return 'Enter a document identifier.';
  if (id.length > MAX_ID_LENGTH) return 'The identifier can have up to 100 characters.';
  if (!ID_PATTERN.test(id)) return 'Use only letters, numbers, _ and -.';
  return isTaken ? 'Another document in this form has the same identifier.' : undefined;
}

function validateFile(file: File | null): string | undefined {
  if (!file) return 'Choose a file.';
  if (!mimeTypeOf(file.name)) {
    return 'Choose a .txt, .md, .html, .csv, .pdf, .doc, .docx, .xls or .xlsx file.';
  }
  if (file.size === 0) return 'The file is empty.';
  return file.size > MAX_DOCUMENT_SIZE ? 'The file can have up to 5 MB.' : undefined;
}

function validateText(text: string): string | undefined {
  if (!text.trim()) return 'Enter the text of the document.';
  return text.length > MAX_DOCUMENT_SIZE
    ? 'The text can have up to 5,242,880 characters.'
    : undefined;
}

/** The console's own line breaks and spaces do not matter in Base64. */
function base64Content(base64: string): string {
  return base64.replace(/\s/g, '');
}

function base64Size(base64: string): number {
  const content = base64Content(base64);
  return Math.floor((content.replace(/=+$/, '').length * 3) / BASE64_GROUP_LENGTH);
}

function validateBase64(base64: string): string | undefined {
  const content = base64Content(base64);
  if (!content) return 'Enter the Base64-encoded content of the document.';
  if (!BASE64_PATTERN.test(content) || content.length % BASE64_GROUP_LENGTH !== 0) {
    return 'Enter a valid Base64-encoded string.';
  }
  return base64Size(content) > MAX_DOCUMENT_SIZE ? 'The document can have up to 5 MB.' : undefined;
}

function validateFileUri(s3Uri: string, isTaken: boolean): string | undefined {
  const key = s3Uri.split('/').slice(3).join('/');
  if (!isS3Uri(s3Uri) || !key || key.endsWith('/')) {
    return 'Enter the S3 URI of a file, such as s3://bucket/file.txt.';
  }
  return isTaken ? 'Another document in this form has the same S3 URI.' : undefined;
}

/** One entry for each document. Of two with the same identifier the later one is wrong. */
export function validateDocuments(
  drafts: readonly DocumentDraft[],
  kind: DocumentFormKind,
): DocumentErrors[] {
  return drafts.map((draft, index) => {
    const id = documentId(draft, kind);
    const isTaken = drafts.slice(0, index).some((other) => documentId(other, kind) === id);
    const errors: DocumentErrors = kind.hasIds ? { id: validateId(id, isTaken) } : {};
    if (kind.origin === 'S3') {
      return { ...errors, s3Uri: validateFileUri(draft.s3Uri.trim(), !kind.hasIds && isTaken) };
    }
    if (draft.input === 'UPLOAD') return { ...errors, file: validateFile(draft.file) };
    return draft.format === 'TEXT'
      ? { ...errors, text: validateText(draft.text) }
      : { ...errors, base64: validateBase64(draft.base64) };
  });
}

function contentSize({ input, file, format, text, base64 }: DocumentDraft): number {
  if (input === 'UPLOAD') return file?.size ?? 0;
  return format === 'TEXT' ? new Blob([text]).size : base64Size(base64);
}

/** One request sends all documents, so their sum has a limit too. A file in Amazon S3 has none. */
export function totalSizeError(
  drafts: readonly DocumentDraft[],
  { origin }: DocumentFormKind,
): string | undefined {
  if (origin === 'S3') return undefined;
  const total = drafts.reduce((sum, draft) => sum + contentSize(draft), 0);
  if (total <= MAX_TOTAL_MEGABYTES * MEGABYTE) return undefined;
  return `The documents have more than ${MAX_TOTAL_MEGABYTES} MB in sum, which is too much for one request. Remove some of them and add them afterwards.`;
}

/** Reads the chosen file. Call it only for a draft without errors. */
export async function toNewDocument(
  draft: DocumentDraft,
  { origin, hasIds }: DocumentFormKind,
): Promise<NewDocument> {
  const id = draft.id.trim();
  if (origin === 'S3') {
    return { source: 'S3', id: hasIds ? id : undefined, s3Uri: draft.s3Uri.trim() };
  }
  if (draft.input === 'UPLOAD' && draft.file) {
    return {
      source: 'FILE',
      id,
      mimeType: mimeTypeOf(draft.file.name) ?? TEXT_MIME_TYPE,
      contentBase64: encodeBase64(new Uint8Array(await draft.file.arrayBuffer())),
    };
  }
  if (draft.format === 'TEXT') return { source: 'TEXT', id, text: draft.text };
  return {
    source: 'FILE',
    id,
    mimeType: draft.base64MimeType,
    contentBase64: base64Content(draft.base64),
  };
}

/** The API refused the documents because a file doesn't exist. */
export function isMissingFile(error: ApiError | null): boolean {
  return error?.code === NO_FILE_CODE;
}

/** The message names each missing file in quotes, so it is shown only while the URI is the same. */
export function missingFileError(error: ApiError | null, s3Uri: string): string | undefined {
  if (!isMissingFile(error) || !error?.message.includes(`"${s3Uri.trim()}"`)) return undefined;
  return 'There is no file at this S3 URI.';
}
