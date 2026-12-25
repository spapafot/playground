import { isKmsKeyArn } from '../../components/kms-key-arn';

export interface ModelKeyDraft {
  usesCustomKey: boolean;
  kmsKeyArn: string;
}

export const DEFAULT_MODEL_KEY: ModelKeyDraft = { usesCustomKey: false, kmsKeyArn: '' };

export function validateModelKey({ usesCustomKey, kmsKeyArn }: ModelKeyDraft): string | undefined {
  if (!usesCustomKey || isKmsKeyArn(kmsKeyArn)) return undefined;
  return 'Choose a key or enter its ARN.';
}

export function toKmsKeyArn({ usesCustomKey, kmsKeyArn }: ModelKeyDraft): string | undefined {
  return usesCustomKey ? kmsKeyArn.trim() : undefined;
}
