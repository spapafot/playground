import { describe, expect, it } from 'vitest';

import type { UploadItem } from './upload-items';
import { DEFAULT_UPLOAD_SETTINGS, getChecksumValueError } from './upload-settings';

const ONE_FILE: UploadItem[] = [
  { id: 'a.txt', file: new File(['abc'], 'a.txt'), name: 'a.txt', folder: '' },
];

function checksumError(precalculatedValue: string): string | undefined {
  return getChecksumValueError({ ...DEFAULT_UPLOAD_SETTINGS, precalculatedValue }, ONE_FILE);
}

describe('getChecksumValueError', () => {
  it('should say what is wrong without repeating the rule under the field', () => {
    // Act
    const errors = [checksumError('YWJj'), checksumError('a'.repeat(129)), checksumError('ab-c')];

    // Assert
    expect(errors).toEqual([
      undefined,
      'The value has 129 characters. Enter at most 128.',
      "The value has characters that Base64 doesn't use.",
    ]);
  });
});
