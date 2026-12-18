import { describe, expect, it } from 'vitest';

import {
  buildCreateGrantInput,
  emptyGrantDraft,
  formatConstraints,
  grantOperationsFor,
  hasGrantErrors,
  takesEncryptionContext,
  validateGrant,
} from './grant-model';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/app';

describe('grantOperationsFor', () => {
  it.each([
    ['SYMMETRIC_DEFAULT', 'ENCRYPT_DECRYPT', 'GenerateDataKey', 'GetPublicKey'],
    ['RSA_2048', 'ENCRYPT_DECRYPT', 'GetPublicKey', 'GenerateDataKey'],
    ['HMAC_256', 'GENERATE_VERIFY_MAC', 'GenerateMac', 'Encrypt'],
    ['ECC_NIST_P256', 'KEY_AGREEMENT', 'DeriveSharedSecret', 'Sign'],
    ['ML_KEM_768', 'ENCAPSULATE_DECAPSULATE', 'Decapsulate', 'Decrypt'],
  ])('should offer the operations KMS allows on %s %s keys', (keySpec, keyUsage, has, lacks) => {
    // Act
    const operations = grantOperationsFor({ keySpec, keyUsage });

    // Assert
    expect(operations).toContain(has);
    expect(operations).toContain('CreateGrant');
    expect(operations).not.toContain(lacks);
  });
});

describe('takesEncryptionContext', () => {
  it('should allow encryption context constraints on symmetric encryption keys only', () => {
    // Act and assert
    expect(
      takesEncryptionContext({ keySpec: 'SYMMETRIC_DEFAULT', keyUsage: 'ENCRYPT_DECRYPT' }),
    ).toBe(true);
    expect(takesEncryptionContext({ keySpec: 'RSA_2048', keyUsage: 'ENCRYPT_DECRYPT' })).toBe(
      false,
    );
  });
});

describe('validateGrant', () => {
  it('should name every missing or invalid field', () => {
    // Arrange
    const draft = {
      ...emptyGrantDraft(),
      retiringPrincipal: 'someone',
      name: 'bad name',
      constraintType: 'equals' as const,
      encryptionContext: [
        { key: '', value: 'x' },
        { key: 'a', value: '1' },
        { key: 'a', value: '2' },
      ],
    };

    // Act
    const errors = validateGrant(draft);

    // Assert
    expect(errors).toEqual({
      granteePrincipal: 'Enter the grantee principal.',
      operations: 'Choose at least one operation.',
      retiringPrincipal: 'Enter the ARN of an IAM user, an IAM role or an AWS account.',
      name: 'Use only letters, numbers, colons (:), slashes (/), _ and -.',
      encryptionContext: ['Enter a key.', null, 'Keys must be unique.'],
    });
    expect(hasGrantErrors(errors)).toBe(true);
  });

  it('should ignore the encryption context rows when no constraint is chosen', () => {
    // Arrange
    const draft = {
      ...emptyGrantDraft(),
      granteePrincipal: ROLE_ARN,
      operations: ['Decrypt'],
      encryptionContext: [{ key: '', value: '' }],
    };

    // Act
    const errors = validateGrant(draft);

    // Assert
    expect(hasGrantErrors(errors)).toBe(false);
  });
});

describe('buildCreateGrantInput', () => {
  it('should leave out empty optional fields and send the subset constraint', () => {
    // Arrange
    const draft = {
      ...emptyGrantDraft(),
      granteePrincipal: ` ${ROLE_ARN} `,
      operations: ['Encrypt'],
      constraintType: 'subset' as const,
      encryptionContext: [{ key: ' team ', value: 'orders' }],
    };

    // Act
    const input = buildCreateGrantInput(draft);

    // Assert
    expect(input).toEqual({
      granteePrincipal: ROLE_ARN,
      operations: ['Encrypt'],
      encryptionContextSubset: { team: 'orders' },
    });
  });
});

describe('formatConstraints', () => {
  it('should show "-" for a grant without constraints', () => {
    // Act
    const text = formatConstraints({
      grantId: 'a',
      name: '',
      granteePrincipal: ROLE_ARN,
      retiringPrincipal: null,
      operations: ['Decrypt'],
      encryptionContextEquals: {},
      encryptionContextSubset: {},
      creationDate: '2026-11-21T10:00:00Z',
    });

    // Assert
    expect(text).toBe('-');
  });
});
