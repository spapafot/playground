import { request } from '../api/client';

/** A KMS key offered by the pickers of other services. */
export interface KmsKeyOption {
  keyId: string;
  arn: string;
  /** Alias names without the "alias/" prefix. */
  aliases: string[];
  keyState: string;
  keySpec: string;
}

/** Under ['kms'], so a mutation in the KMS pages that refreshes that prefix refreshes it too. */
export const kmsKeyOptionsQueryKey = ['kms', 'key-options'] as const;

const ENABLED_STATE = 'Enabled';
// The services that encrypt data at rest accept symmetric keys only
const SYMMETRIC_KEY_SPEC = 'SYMMETRIC_DEFAULT';

/** The customer managed keys that other services can encrypt with. */
export async function listKmsKeyOptions(): Promise<KmsKeyOption[]> {
  const { keys } = await request<{ keys: KmsKeyOption[] }>('/kms/keys?manager=customer');
  return keys.filter((key) => key.keyState === ENABLED_STATE && key.keySpec === SYMMETRIC_KEY_SPEC);
}

/** A key as the console names it: its first alias, or its ID when it has none. */
export function kmsKeyOptionLabel(key: Pick<KmsKeyOption, 'aliases' | 'keyId'>): string {
  return key.aliases[0] ?? key.keyId;
}
