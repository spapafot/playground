import type { BulkOutputType, BulkPutInput, CompressionType } from '../dynamodb-types';
import { parseS3Uri, validateS3Uri } from '../s3-uri';

// DynamoDB refuses a lower write limit for a bulk operation
export const MIN_WRITE_REQUEST_UNITS = 1024;

export interface BulkPutDraft {
  tableName: string;
  inputUri: string;
  inputFormat: 'DYNAMODB_JSON' | 'ION';
  compression: CompressionType;
  outputUri: string;
  outputTypes: BulkOutputType[];
  performanceTier: 'STANDARD' | 'ACCELERATED';
  /** Empty for no limit. */
  maxWriteRequestUnits: string;
}

export interface BulkPutErrors {
  tableName?: string;
  inputUri?: string;
  outputUri?: string;
  outputTypes?: string;
  maxWriteRequestUnits?: string;
}

export function createBulkPutDraft(tableName: string): BulkPutDraft {
  return {
    tableName,
    inputUri: '',
    inputFormat: 'DYNAMODB_JSON',
    compression: 'NONE',
    outputUri: '',
    outputTypes: ['ERROR'],
    performanceTier: 'STANDARD',
    maxWriteRequestUnits: '',
  };
}

function validateMaxUnits(text: string): string | undefined {
  const trimmed = text.trim();
  if (!trimmed) {
    return undefined;
  }
  return /^\d+$/.test(trimmed) && Number(trimmed) >= MIN_WRITE_REQUEST_UNITS
    ? undefined
    : `Enter a whole number of ${MIN_WRITE_REQUEST_UNITS} or more.`;
}

export function validateBulkPut(draft: BulkPutDraft): BulkPutErrors {
  return {
    tableName: draft.tableName ? undefined : 'Choose a destination table.',
    inputUri: validateS3Uri(draft.inputUri, 'of the items to put'),
    outputUri: validateS3Uri(draft.outputUri, 'for the report'),
    outputTypes:
      draft.outputTypes.length === 0 ? 'Choose at least one kind of record to report.' : undefined,
    maxWriteRequestUnits: validateMaxUnits(draft.maxWriteRequestUnits),
  };
}

export function hasBulkPutErrors(errors: BulkPutErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

export function toBulkPutInput(draft: BulkPutDraft): BulkPutInput {
  const input = parseS3Uri(draft.inputUri) ?? { bucket: '', prefix: '' };
  const output = parseS3Uri(draft.outputUri) ?? { bucket: '', prefix: '' };
  const maxUnits = draft.maxWriteRequestUnits.trim();
  return {
    tableName: draft.tableName,
    inputBucket: input.bucket,
    ...(input.prefix ? { inputPrefix: input.prefix } : {}),
    inputFormat: draft.inputFormat,
    compression: draft.compression,
    outputBucket: output.bucket,
    ...(output.prefix ? { outputPrefix: output.prefix } : {}),
    outputTypes: draft.outputTypes,
    performanceTier: draft.performanceTier,
    ...(maxUnits ? { maxWriteRequestUnits: Number(maxUnits) } : {}),
  };
}
