import {
  type DateTimeValue,
  EMPTY_DATE_TIME,
  isDateTimeComplete,
  utcToIso,
} from '../../../components/date-time-value';
import type { ImportKeyMaterialInput, ImportType } from '../kms-types';

// KMS accepts an expiration date at most 365 days after the import
const MAX_EXPIRATION_DAYS = 365;
const MS_PER_DAY = 86_400_000;
const MAX_DESCRIPTION_LENGTH = 256;
const DESCRIPTION_PATTERN = /^[a-zA-Z0-9:/_\s.-]+$/;
// A private RSA_4096 key in PEM is about 3.3 KB; anything near this is not key material
const MAX_FILE_BYTES = 12288;

export type ExpirationOption = 'doesNotExpire' | 'expires';

export interface ImportDraft {
  file: File | null;
  importType: ImportType;
  description: string;
  expiration: ExpirationOption;
  expiresAt: DateTimeValue;
}

export function emptyImportDraft(importType: ImportType): ImportDraft {
  return {
    file: null,
    importType,
    description: '',
    expiration: 'doesNotExpire',
    expiresAt: EMPTY_DATE_TIME,
  };
}

export interface ImportErrors {
  file: string | null;
  description: string | null;
  expiresAt: string | null;
}

function expirationError(draft: ImportDraft, now: number): string | null {
  if (draft.expiration === 'doesNotExpire') return null;
  if (!isDateTimeComplete(draft.expiresAt)) return 'Enter the expiration date and time.';
  const expiresAt = Date.parse(utcToIso(draft.expiresAt));
  if (Number.isNaN(expiresAt)) return 'Enter a valid date and time.';
  if (expiresAt <= now) return 'The expiration date must be in the future.';
  if (expiresAt > now + MAX_EXPIRATION_DAYS * MS_PER_DAY) {
    return `The expiration date must be within ${MAX_EXPIRATION_DAYS} days.`;
  }
  return null;
}

function descriptionError(description: string): string | null {
  if (!description) return null;
  if (description.length > MAX_DESCRIPTION_LENGTH) {
    return `Use ${MAX_DESCRIPTION_LENGTH} characters or fewer.`;
  }
  return DESCRIPTION_PATTERN.test(description)
    ? null
    : 'Use only letters, numbers, spaces and these characters: : / _ . -';
}

export function validateImport(draft: ImportDraft, now = Date.now()): ImportErrors {
  let file: string | null = null;
  if (!draft.file) file = 'Choose a key material file.';
  else if (draft.file.size === 0) file = 'The file is empty.';
  else if (draft.file.size > MAX_FILE_BYTES) file = 'The file is too large to be key material.';
  return {
    file,
    description: descriptionError(draft.description.trim()),
    expiresAt: expirationError(draft, now),
  };
}

export function hasImportErrors(errors: ImportErrors): boolean {
  return Object.values(errors).some((message) => message !== null);
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Call it only for a draft without errors. */
export async function buildImportInput(
  draft: ImportDraft,
  takesDescription: boolean,
): Promise<ImportKeyMaterialInput> {
  const bytes = new Uint8Array(await (draft.file as File).arrayBuffer());
  const description = draft.description.trim();
  return {
    material: toBase64(bytes),
    expiresAt: draft.expiration === 'expires' ? utcToIso(draft.expiresAt) : null,
    importType: draft.importType,
    ...(takesDescription && description ? { description } : {}),
  };
}
