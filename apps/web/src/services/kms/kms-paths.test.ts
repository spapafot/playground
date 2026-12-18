import { describe, expect, it } from 'vitest';

import { keyTabsFor, keyTabTitle, readKeyTab } from './kms-paths';
import type { KeySummary } from './kms-types';

type TabSubject = Pick<KeySummary, 'keyManager' | 'keySpec' | 'origin'>;

const symmetricKey: TabSubject = {
  keyManager: 'CUSTOMER',
  keySpec: 'SYMMETRIC_DEFAULT',
  origin: 'AWS_KMS',
};

describe('keyTabsFor', () => {
  it.each<[string, TabSubject, string[]]>([
    [
      'an AWS managed key',
      { ...symmetricKey, keyManager: 'AWS' },
      ['keyPolicy', 'cryptographicConfiguration'],
    ],
    [
      'a symmetric encryption key',
      symmetricKey,
      ['keyPolicy', 'cryptographicConfiguration', 'tags', 'keyRotation', 'aliases', 'grants'],
    ],
    [
      'a symmetric key with imported material',
      { ...symmetricKey, origin: 'EXTERNAL' },
      ['keyPolicy', 'cryptographicConfiguration', 'keyMaterial', 'tags', 'aliases', 'grants'],
    ],
    [
      'an asymmetric key with imported material',
      { ...symmetricKey, keySpec: 'RSA_2048', origin: 'EXTERNAL' },
      [
        'keyPolicy',
        'cryptographicConfiguration',
        'publicKey',
        'keyMaterial',
        'tags',
        'aliases',
        'grants',
      ],
    ],
    [
      'an HMAC key',
      { ...symmetricKey, keySpec: 'HMAC_256' },
      ['keyPolicy', 'cryptographicConfiguration', 'tags', 'aliases', 'grants'],
    ],
  ])('should give %s its tabs', (_kind, key, tabs) => {
    // Act
    const result = keyTabsFor(key);

    // Assert
    expect(result).toEqual(tabs);
  });
});

describe('readKeyTab', () => {
  it('should fall back to the key policy for a tab the key does not have', () => {
    // Arrange
    const searchParams = new URLSearchParams('tab=publicKey');

    // Act
    const tab = readKeyTab(searchParams, symmetricKey);

    // Assert
    expect(tab).toBe('keyPolicy');
  });
});

describe('keyTabTitle', () => {
  it.each([
    ['tab=grants', 'Grants'],
    ['tab=unknown', 'Key policy'],
    ['', 'Key policy'],
  ])('should title %j as %j', (query, title) => {
    // Act
    const result = keyTabTitle(new URLSearchParams(query));

    // Assert
    expect(result).toBe(title);
  });
});
