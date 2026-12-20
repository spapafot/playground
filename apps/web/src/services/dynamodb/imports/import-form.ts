import type {
  CompressionType,
  CreateTableInput,
  ImportFormat,
  ImportInput,
} from '../dynamodb-types';
import { parseS3Uri, validateS3Uri } from '../s3-uri';

export type CsvHeaderMode = 'first-line' | 'custom';

export interface ImportOptionsDraft {
  s3Uri: string;
  compression: CompressionType;
  format: ImportFormat;
  csvHeaderMode: CsvHeaderMode;
  /** Comma-separated column names, for custom headers. */
  csvHeaders: string;
  csvDelimiter: string;
}

export interface ImportOptionsErrors {
  s3Uri?: string;
  csvHeaders?: string;
}

export const CSV_DELIMITER_OPTIONS = [
  { value: ',', label: 'Comma (,)' },
  { value: '\t', label: 'Tab (\\t)' },
  { value: ':', label: 'Colon (:)' },
  { value: ';', label: 'Semicolon (;)' },
  { value: '|', label: 'Pipe (|)' },
  { value: ' ', label: 'Space' },
];

export const DEFAULT_IMPORT_OPTIONS: ImportOptionsDraft = {
  s3Uri: '',
  compression: 'NONE',
  format: 'DYNAMODB_JSON',
  csvHeaderMode: 'first-line',
  csvHeaders: '',
  csvDelimiter: ',',
};

function parseHeaders(text: string): string[] {
  return text
    .split(',')
    .map((header) => header.trim())
    .filter((header) => header !== '');
}

export function validateImportOptions(draft: ImportOptionsDraft): ImportOptionsErrors {
  const isCustomCsv = draft.format === 'CSV' && draft.csvHeaderMode === 'custom';
  return {
    s3Uri: validateS3Uri(draft.s3Uri, 'to import from'),
    csvHeaders:
      isCustomCsv && parseHeaders(draft.csvHeaders).length === 0
        ? 'Enter the column names, separated by commas.'
        : undefined,
  };
}

export function hasImportOptionsErrors(errors: ImportOptionsErrors): boolean {
  return errors.s3Uri !== undefined || errors.csvHeaders !== undefined;
}

/** The import request for valid options and the table that Create table would create. */
export function toImportInput(draft: ImportOptionsDraft, table: CreateTableInput): ImportInput {
  const location = parseS3Uri(draft.s3Uri) ?? { bucket: '', prefix: '' };
  const isCsv = draft.format === 'CSV';
  return {
    s3Bucket: location.bucket,
    ...(location.prefix ? { s3KeyPrefix: location.prefix } : {}),
    format: draft.format,
    compression: draft.compression,
    ...(isCsv ? { csvDelimiter: draft.csvDelimiter } : {}),
    ...(isCsv && draft.csvHeaderMode === 'custom'
      ? { csvHeaders: parseHeaders(draft.csvHeaders) }
      : {}),
    table: {
      name: table.name,
      partitionKey: table.partitionKey,
      ...(table.sortKey ? { sortKey: table.sortKey } : {}),
      billingMode: table.billingMode,
      ...(table.billingMode === 'PROVISIONED'
        ? { readCapacity: table.readCapacity, writeCapacity: table.writeCapacity }
        : {}),
      globalIndexes: table.globalIndexes,
      encryption: table.encryption,
    },
  };
}
