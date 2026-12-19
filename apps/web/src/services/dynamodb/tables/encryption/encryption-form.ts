import type { EncryptionInput, EncryptionType, TableDetail } from '../../dynamodb-types';

/** DynamoDB's AWS managed key, offered first in the key field. */
export const DYNAMODB_AWS_MANAGED_KEY = 'aws/dynamodb';

export interface EncryptionDraft {
  type: EncryptionType;
  /** Customer managed keys only: an ARN, key ID or alias. */
  kmsKeyId: string;
}

export const DEFAULT_ENCRYPTION_DRAFT: EncryptionDraft = { type: 'AWS_OWNED', kmsKeyId: '' };

export function encryptionDraftFromTable(table: TableDetail): EncryptionDraft {
  return {
    type: table.encryption.type,
    kmsKeyId:
      table.encryption.type === 'CUSTOMER_MANAGED' ? (table.encryption.kmsKeyArn ?? '') : '',
  };
}

export function validateEncryption(draft: EncryptionDraft): string | undefined {
  return draft.type === 'CUSTOMER_MANAGED' && !draft.kmsKeyId.trim()
    ? 'Choose an AWS KMS key or enter its ARN or alias.'
    : undefined;
}

export function toEncryptionInput(draft: EncryptionDraft): EncryptionInput {
  return draft.type === 'CUSTOMER_MANAGED'
    ? { type: draft.type, kmsKeyId: draft.kmsKeyId.trim() }
    : { type: draft.type };
}

/** True when saving the draft would change the table's encryption. */
export function isEncryptionChanged(draft: EncryptionDraft, table: TableDetail): boolean {
  if (draft.type !== table.encryption.type) {
    return true;
  }
  return draft.type === 'CUSTOMER_MANAGED' && draft.kmsKeyId.trim() !== table.encryption.kmsKeyArn;
}
