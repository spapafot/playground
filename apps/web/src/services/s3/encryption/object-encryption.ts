import {
  DEFAULT_ENCRYPTION_DRAFT,
  type EncryptionDraft,
  type EncryptionSettings,
  getKmsKeyError,
  toEncryptionSettings,
} from './encryption-draft';

/** The encryption of objects while it is edited: the bucket's default, or a key of their own. */
export interface ObjectEncryptionDraft {
  isSpecified: boolean;
  encryption: EncryptionDraft;
}

export const BUCKET_DEFAULT_ENCRYPTION: ObjectEncryptionDraft = {
  isSpecified: false,
  encryption: DEFAULT_ENCRYPTION_DRAFT,
};

/** Null leaves the encryption to the bucket. */
export function toObjectEncryption(draft: ObjectEncryptionDraft): EncryptionSettings | null {
  return draft.isSpecified ? toEncryptionSettings(draft.encryption) : null;
}

export function isObjectEncryptionValid(draft: ObjectEncryptionDraft): boolean {
  return !draft.isSpecified || getKmsKeyError(draft.encryption) === undefined;
}
