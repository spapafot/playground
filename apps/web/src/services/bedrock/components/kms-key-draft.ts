import { isKmsKeyArn } from './kms-key-arn';

export interface KmsKeyDraft {
  usesCustomKey: boolean;
  kmsKeyArn: string;
}

export const DEFAULT_KMS_KEY: KmsKeyDraft = { usesCustomKey: false, kmsKeyArn: '' };

export function validateKmsKeyDraft({ usesCustomKey, kmsKeyArn }: KmsKeyDraft): string | undefined {
  if (!usesCustomKey || isKmsKeyArn(kmsKeyArn)) return undefined;
  return 'Choose a key or enter its ARN.';
}

export function toKmsKeyArn({ usesCustomKey, kmsKeyArn }: KmsKeyDraft): string | undefined {
  return usesCustomKey ? kmsKeyArn.trim() : undefined;
}
