import {
  EMPTY_DATE_TIME,
  isDateTimeComplete,
  utcToIso,
  type DateTimeValue,
} from '../../../components/date-time-value';
import type { ExportFormat, ExportInput, ExportType, ExportViewType } from '../dynamodb-types';
import { parseS3Uri, validateS3Uri } from '../s3-uri';

// The emulator refuses shorter prefixes with a validation error
const MIN_PREFIX_LENGTH = 3;
// DynamoDB exports at least 15 minutes and at most 24 hours of changes
const MIN_INCREMENTAL_MINUTES = 15;
const MAX_INCREMENTAL_HOURS = 24;
const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;

export type ExportTimeMode = 'current' | 'specific';
export type ExportKeyType = 'AES256' | 'KMS';

export interface ExportDraft {
  tableName: string;
  s3Uri: string;
  type: ExportType;
  timeMode: ExportTimeMode;
  exportTime: DateTimeValue;
  fromTime: DateTimeValue;
  toTime: DateTimeValue;
  viewType: ExportViewType;
  format: ExportFormat;
  keyType: ExportKeyType;
  kmsKeyId: string;
}

export interface ExportDraftErrors {
  tableName?: string;
  s3Uri?: string;
  exportTime?: string;
  fromTime?: string;
  toTime?: string;
  kmsKeyId?: string;
}

export function createExportDraft(tableName: string): ExportDraft {
  return {
    tableName,
    s3Uri: '',
    type: 'FULL_EXPORT',
    timeMode: 'current',
    exportTime: EMPTY_DATE_TIME,
    fromTime: EMPTY_DATE_TIME,
    toTime: EMPTY_DATE_TIME,
    viewType: 'NEW_AND_OLD_IMAGES',
    format: 'DYNAMODB_JSON',
    keyType: 'AES256',
    kmsKeyId: '',
  };
}

function validateDestination(s3Uri: string): string | undefined {
  const error = validateS3Uri(s3Uri, 'to export to');
  if (error) {
    return error;
  }
  const prefix = parseS3Uri(s3Uri)?.prefix ?? '';
  return prefix !== '' && prefix.length < MIN_PREFIX_LENGTH
    ? `The S3 prefix needs at least ${MIN_PREFIX_LENGTH} characters.`
    : undefined;
}

function timeOf(value: DateTimeValue): number {
  return new Date(utcToIso(value)).getTime();
}

/** DynamoDB refuses export times and period ends after the current time. */
function validatePeriod(
  draft: ExportDraft,
  now: Date,
): Pick<ExportDraftErrors, 'fromTime' | 'toTime'> {
  const fromTime = isDateTimeComplete(draft.fromTime) ? undefined : 'Enter a date and a time.';
  const toTime = isDateTimeComplete(draft.toTime) ? undefined : 'Enter a date and a time.';
  if (fromTime || toTime) {
    return { fromTime, toTime };
  }
  if (timeOf(draft.toTime) > now.getTime()) {
    return { toTime: "The export period can't end in the future." };
  }
  const length = timeOf(draft.toTime) - timeOf(draft.fromTime);
  if (length <= 0) {
    return { toTime: 'The export period must end after it starts.' };
  }
  if (length < MIN_INCREMENTAL_MINUTES * MS_PER_MINUTE) {
    return { toTime: `The export period must be at least ${MIN_INCREMENTAL_MINUTES} minutes.` };
  }
  return length > MAX_INCREMENTAL_HOURS * MS_PER_HOUR
    ? { toTime: `The export period can be at most ${MAX_INCREMENTAL_HOURS} hours.` }
    : {};
}

/** `isPitrOn` is null while the chosen table is loading. */
export function validateExportDraft(
  draft: ExportDraft,
  isPitrOn: boolean | null,
  now: Date = new Date(),
): ExportDraftErrors {
  const errors: ExportDraftErrors = {
    tableName: !draft.tableName
      ? 'Choose a source table.'
      : isPitrOn === false
        ? `Point-in-time recovery is off for ${draft.tableName}. Turn it on before you export the table.`
        : undefined,
    s3Uri: validateDestination(draft.s3Uri),
    kmsKeyId:
      draft.keyType === 'KMS' && !draft.kmsKeyId.trim()
        ? 'Choose an AWS KMS key or enter its ARN or alias.'
        : undefined,
  };
  if (draft.type === 'INCREMENTAL_EXPORT') {
    return { ...errors, ...validatePeriod(draft, now) };
  }
  if (draft.timeMode !== 'specific') {
    return errors;
  }
  if (!isDateTimeComplete(draft.exportTime)) {
    return { ...errors, exportTime: 'Enter a date and a time.' };
  }
  return timeOf(draft.exportTime) > now.getTime()
    ? { ...errors, exportTime: "The export time can't be in the future." }
    : errors;
}

export function hasExportDraftErrors(errors: ExportDraftErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

export function toExportInput(draft: ExportDraft): ExportInput {
  const location = parseS3Uri(draft.s3Uri) ?? { bucket: '', prefix: '' };
  return {
    tableName: draft.tableName,
    s3Bucket: location.bucket,
    ...(location.prefix ? { s3Prefix: location.prefix } : {}),
    format: draft.format,
    type: draft.type,
    ...(draft.type === 'FULL_EXPORT' && draft.timeMode === 'specific'
      ? { exportTime: utcToIso(draft.exportTime) }
      : {}),
    ...(draft.type === 'INCREMENTAL_EXPORT'
      ? {
          incremental: {
            fromTime: utcToIso(draft.fromTime),
            toTime: utcToIso(draft.toTime),
            viewType: draft.viewType,
          },
        }
      : {}),
    sseAlgorithm: draft.keyType,
    ...(draft.keyType === 'KMS' ? { kmsKeyId: draft.kmsKeyId.trim() } : {}),
  };
}
