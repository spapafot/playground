import { describe, expect, it } from 'vitest';

import { DEFAULT_KMS_KEY, toKmsKeyArn, validateKmsKeyDraft } from './kms-key-draft';

const KMS_KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/11111111-2222-3333-4444-555555555555';

describe('KMS key draft', () => {
  it('should take the ARN of a KMS key and no alias', () => {
    expect(validateKmsKeyDraft({ usesCustomKey: true, kmsKeyArn: KMS_KEY_ARN })).toBeUndefined();
    expect(validateKmsKeyDraft({ usesCustomKey: true, kmsKeyArn: 'alias/lc-key' })).toBeDefined();
  });

  it('should leave the key out while the default key is chosen', () => {
    const draft = { usesCustomKey: false, kmsKeyArn: 'alias/lc-key' };

    expect(validateKmsKeyDraft(DEFAULT_KMS_KEY)).toBeUndefined();
    expect(validateKmsKeyDraft(draft)).toBeUndefined();
    expect(toKmsKeyArn(draft)).toBeUndefined();
  });
});
