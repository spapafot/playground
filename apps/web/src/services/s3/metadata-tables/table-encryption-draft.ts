import type { TableEncryption } from './metadata-tables-api';

export interface TableEncryptionDraft {
  type: 'default' | 'AES256' | 'aws:kms';
  kmsKeyArn: string;
}

export const DEFAULT_TABLE_ENCRYPTION: TableEncryptionDraft = { type: 'default', kmsKeyArn: '' };

export function toTableEncryption({ type, kmsKeyArn }: TableEncryptionDraft): TableEncryption {
  if (type === 'default') return null;
  return type === 'AES256' ? { type } : { type, kmsKeyArn: kmsKeyArn.trim() };
}

export function getTableEncryptionError(draft: TableEncryptionDraft): string | undefined {
  return draft.type === 'aws:kms' && !draft.kmsKeyArn.trim() ? 'Choose an AWS KMS key.' : undefined;
}
