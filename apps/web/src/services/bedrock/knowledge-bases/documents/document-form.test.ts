import { describe, expect, it } from 'vitest';

import { ApiError } from '../../../../api/client';
import { hasErrors } from '../../components/form-errors';
import {
  type DocumentDraft,
  type DocumentFormKind,
  emptyDocument,
  missingFileError,
  toNewDocument,
  totalSizeError,
  validateDocuments,
} from './document-form';

const DIRECT: DocumentFormKind = { origin: 'DIRECT', hasIds: true };
const CUSTOM_S3: DocumentFormKind = { origin: 'S3', hasIds: true };
const S3_SOURCE: DocumentFormKind = { origin: 'S3', hasIds: false };
const FILE_URI = 's3://lc-docs/docs/a.txt';

function draft(changes: Partial<DocumentDraft> = {}): DocumentDraft {
  return { ...emptyDocument(0), id: 'faq', ...changes };
}

function fileOfSize(name: string, size: number): File {
  const file = new File(['x'], name);
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('totalSizeError', () => {
  const MEGABYTE = 1024 * 1024;
  const files = (...sizes: number[]) =>
    sizes.map((size) => draft({ file: fileOfSize('a.txt', size) }));

  it('should refuse more than 11 MB in sum', () => {
    expect(totalSizeError(files(5 * MEGABYTE, 5 * MEGABYTE, MEGABYTE), DIRECT)).toBeUndefined();
    expect(totalSizeError(files(5 * MEGABYTE, 5 * MEGABYTE, MEGABYTE + 1), DIRECT)).toMatch(
      /more than 11 MB in sum/,
    );
  });

  it('should count the bytes of a text, not its characters', () => {
    const text = draft({ input: 'INLINE', text: '\u03b1'.repeat(MEGABYTE) });

    expect(totalSizeError([...files(5 * MEGABYTE, 4 * MEGABYTE), text], DIRECT)).toBeUndefined();
    expect(totalSizeError([...files(5 * MEGABYTE, 5 * MEGABYTE), text], DIRECT)).toBeDefined();
  });

  it('should count neither the hidden kind of content nor files in Amazon S3', () => {
    const [large] = files(20 * MEGABYTE);
    const hidden = { ...large, input: 'INLINE', text: 'Cats' } as DocumentDraft;

    expect(totalSizeError([hidden], DIRECT)).toBeUndefined();
    expect(totalSizeError([large as DocumentDraft], CUSTOM_S3)).toBeUndefined();
  });
});

describe('validateDocuments', () => {
  it('should accept a file, a text and a file in Amazon S3', () => {
    const file = draft({ file: new File(['Cats'], 'cats.TXT') });
    const text = draft({ id: 'text', input: 'INLINE', text: 'Cats' });

    expect(hasErrors(validateDocuments([file, text], DIRECT))).toBe(false);
    expect(hasErrors(validateDocuments([draft({ s3Uri: FILE_URI })], CUSTOM_S3))).toBe(false);
  });

  it('should ask for an identifier that the form has only once', () => {
    const text = { input: 'INLINE', text: 'Cats' } as const;
    const errors = validateDocuments(
      [draft(text), draft({ ...text, id: ' faq ' }), draft({ ...text, id: ' ' })],
      DIRECT,
    );

    expect(errors.map(({ id }) => id)).toEqual([
      undefined,
      'Another document in this form has the same identifier.',
      'Enter a document identifier.',
    ]);
  });

  it.each<[string, File | null, string]>([
    ['no file', null, 'Choose a file.'],
    [
      'another kind of file',
      new File(['x'], 'cats.png'),
      'Choose a .txt, .md, .html, .csv, .pdf, .doc, .docx, .xls or .xlsx file.',
    ],
    ['an empty file', new File([], 'cats.txt'), 'The file is empty.'],
    ['a large file', fileOfSize('a.txt', 5_242_881), 'The file can have up to 5 MB.'],
  ])('should refuse %s', (_what, file, message) => {
    expect(validateDocuments([draft({ file })], DIRECT)[0]?.file).toBe(message);
  });

  it.each([
    ['cats.txt', 'Use only letters, numbers, _ and -.'],
    ['a'.repeat(101), 'The identifier can have up to 100 characters.'],
  ])('should refuse the identifier %s', (id, message) => {
    const [errors] = validateDocuments([draft({ id, input: 'INLINE', text: 'Cats' })], DIRECT);

    expect(errors?.id).toBe(message);
  });

  it.each([
    ['', 'Enter the Base64-encoded content of the document.'],
    ['Q2F0', undefined],
    [` ${btoa('Cats')}\n`, undefined],
    ['Q2F', 'Enter a valid Base64-encoded string.'],
    ['<p>Cats</p>', 'Enter a valid Base64-encoded string.'],
    ['Q'.repeat(7_000_000), 'The document can have up to 5 MB.'],
  ])('should check the Base64-encoded string %#', (base64, message) => {
    const [errors] = validateDocuments(
      [draft({ input: 'INLINE', format: 'BASE64', base64 })],
      DIRECT,
    );

    expect(errors?.base64).toBe(message);
  });

  it('should check only the kind of content that is chosen', () => {
    const [errors] = validateDocuments([draft({ input: 'INLINE', text: ' ' })], DIRECT);

    expect(errors).toEqual({ id: undefined, text: 'Enter the text of the document.' });
  });

  it.each(['', 's3://lc-docs', 's3://lc-docs/', 's3://lc-docs/docs/', 'https://example.com/a'])(
    'should refuse "%s" as a file',
    (s3Uri) => {
      expect(validateDocuments([draft({ s3Uri })], CUSTOM_S3)[0]?.s3Uri).toBe(
        'Enter the S3 URI of a file, such as s3://bucket/file.txt.',
      );
    },
  );

  it('should take the same file twice only under two identifiers', () => {
    const drafts = [draft({ s3Uri: FILE_URI }), draft({ id: 'faq-2', s3Uri: FILE_URI })];

    expect(hasErrors(validateDocuments(drafts, CUSTOM_S3))).toBe(false);
    expect(validateDocuments(drafts, S3_SOURCE)[1]).toEqual({
      s3Uri: 'Another document in this form has the same S3 URI.',
    });
  });
});

describe('toNewDocument', () => {
  it('should send a file with the media type of its name', async () => {
    const file = new File(['# Cats'], 'cats.md');

    expect(await toNewDocument(draft({ id: ' faq ', file }), DIRECT)).toEqual({
      source: 'FILE',
      id: 'faq',
      mimeType: 'text/plain',
      contentBase64: btoa('# Cats'),
    });
  });

  it('should send plain text as text and a Base64-encoded string as a file', async () => {
    const text = draft({ input: 'INLINE', text: ' Cats ' });
    const encoded = draft({
      input: 'INLINE',
      format: 'BASE64',
      base64: `${btoa('<p>Cats</p>')}\n`,
      base64MimeType: 'text/html',
    });

    expect(await toNewDocument(text, DIRECT)).toEqual({
      source: 'TEXT',
      id: 'faq',
      text: ' Cats ',
    });
    expect(await toNewDocument(encoded, DIRECT)).toEqual({
      source: 'FILE',
      id: 'faq',
      mimeType: 'text/html',
      contentBase64: btoa('<p>Cats</p>'),
    });
  });

  it('should send the identifier of a file in Amazon S3 only to a custom data source', async () => {
    const file = draft({ s3Uri: ` ${FILE_URI} ` });

    expect(await toNewDocument(file, CUSTOM_S3)).toEqual({
      source: 'S3',
      id: 'faq',
      s3Uri: FILE_URI,
    });
    expect(await toNewDocument(file, S3_SOURCE)).toEqual({ source: 'S3', s3Uri: FILE_URI });
  });
});

describe('missingFileError', () => {
  const error = new ApiError(400, 'NoSuchDocumentFile', `There is no file at "${FILE_URI}".`);

  it('should show only at the URI that was refused', () => {
    expect(missingFileError(error, ` ${FILE_URI}`)).toBe('There is no file at this S3 URI.');
    expect(missingFileError(error, 's3://lc-docs/docs/a')).toBeUndefined();
    expect(missingFileError(null, FILE_URI)).toBeUndefined();
  });

  it('should not show for another refusal', () => {
    const other = new ApiError(400, 'ValidationException', `"${FILE_URI}" is too long.`);

    expect(missingFileError(other, FILE_URI)).toBeUndefined();
  });
});
