import type { EncryptionType } from '../s3-types';

export const SSE_S3: EncryptionType = 'AES256';
export const SSE_KMS: EncryptionType = 'aws:kms';
export const DSSE_KMS: EncryptionType = 'aws:kms:dsse';

/** The key S3 falls back to when a KMS encryption type names none. */
export const AWS_MANAGED_KEY = 'aws/s3';
export const AWS_MANAGED_KEY_ALIAS = `alias/${AWS_MANAGED_KEY}`;

/** Encryption settings while they are edited; the key may still be empty. */
export interface EncryptionDraft {
  type: EncryptionType;
  kmsKeyId: string;
  bucketKeyEnabled: boolean;
}

/** What the API takes: the key only for the KMS types. */
export interface EncryptionSettings {
  type: EncryptionType;
  kmsKeyId: string | null;
  bucketKeyEnabled: boolean;
}

/** The console turns the bucket key on for new configurations. */
export const DEFAULT_ENCRYPTION_DRAFT: EncryptionDraft = {
  type: SSE_S3,
  kmsKeyId: AWS_MANAGED_KEY_ALIAS,
  bucketKeyEnabled: true,
};

export function toEncryptionDraft(settings: EncryptionSettings | null): EncryptionDraft {
  if (!settings) return DEFAULT_ENCRYPTION_DRAFT;
  return {
    type: settings.type,
    kmsKeyId: settings.kmsKeyId ?? AWS_MANAGED_KEY_ALIAS,
    bucketKeyEnabled: settings.bucketKeyEnabled,
  };
}

export function toEncryptionSettings(draft: EncryptionDraft): EncryptionSettings {
  return {
    type: draft.type,
    kmsKeyId: draft.type === SSE_S3 ? null : draft.kmsKeyId.trim(),
    bucketKeyEnabled: draft.type !== DSSE_KMS && draft.bucketKeyEnabled,
  };
}

export function getKmsKeyError(draft: EncryptionDraft): string | undefined {
  const needsKey = draft.type !== SSE_S3;
  return needsKey && !draft.kmsKeyId.trim() ? 'Choose an AWS KMS key.' : undefined;
}
