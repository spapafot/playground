import { describe, expect, it } from 'vitest';

import {
  formatTemplatePrefix,
  formatTemplateUses,
  isTemplateFormValid,
  toTemplateFormValues,
  toTemplateInput,
  validateTemplateForm,
} from './template-form-model';

const ALIAS_ARN = 'arn:aws:kms:us-east-1:000000000000:alias/web';
const KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/1f6c51e7-9a55-403f-b9cc-9967aa281c33';

function valuesFor(prefix: string) {
  return { ...toTemplateFormValues(null), prefix: { isRoot: false, prefix } };
}

describe('template form model', () => {
  it('should send ROOT for any prefix, and null for empty policies', () => {
    // Arrange
    const values = { ...valuesFor('old'), prefix: { isRoot: true, prefix: 'old' } };

    // Act
    const { prefix, input } = toTemplateInput(values);

    // Assert
    expect(prefix).toBe('ROOT');
    expect(input).toMatchObject({ repositoryPolicy: null, lifecyclePolicy: null, tags: {} });
  });

  it.each([
    ['alias/aws/ecr', undefined, null],
    [KEY_ARN, KEY_ARN, null],
    ['alias/web', 'alias/web', expect.stringMatching(/takes no alias/)],
    [ALIAS_ARN, ALIAS_ARN, expect.stringMatching(/takes no alias/)],
  ])('should send the key %s as %s', (kmsKey, sentKey, error) => {
    const values = { ...valuesFor('prod'), encryptionType: 'KMS' as const, kmsKey };
    expect(toTemplateInput(values).input.kmsKey).toBe(sentKey);
    expect(validateTemplateForm(values).kmsKey).toEqual(error);
  });

  it('should find each missing or wrong field', () => {
    // Act
    const errors = validateTemplateForm({
      ...valuesFor(''),
      description: 'x'.repeat(257),
      appliedFor: [],
      repositoryPolicy: '{',
      lifecyclePolicy: '[]',
    });

    // Assert
    expect(errors).toEqual({
      prefix: 'Enter a prefix.',
      description: 'The description can be at most 256 characters.',
      appliedFor: 'Choose at least one.',
      exclusionDraft: null,
      kmsKey: null,
      repositoryPolicy: 'The policy is not valid JSON.',
      lifecyclePolicy: 'The policy must be a JSON object.',
    });
  });

  it('should refuse a tag without a key', () => {
    const values = { ...valuesFor('prod'), tags: [{ key: '', value: 'web' }] };
    expect(isTemplateFormValid(values)).toBe(false);
    expect(isTemplateFormValid(valuesFor('prod'))).toBe(true);
  });

  it('should name uses in the order of the form', () => {
    expect(formatTemplateUses(['CREATE_ON_PUSH', 'PULL_THROUGH_CACHE'])).toBe(
      'Pull through cache, Create on push',
    );
    expect(formatTemplatePrefix('ROOT')).toBe('Any prefix (ROOT)');
  });
});
