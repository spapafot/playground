import { describe, expect, it } from 'vitest';

import {
  accessKeysCsvFileName,
  buildAccessKeysCsv,
  validateBestPractices,
  validateDescription,
} from './access-key-model';

describe('access key model', () => {
  describe('validateBestPractices', () => {
    it('should ask for a use case first, then for the confirmation', () => {
      // Act
      const withoutUseCase = validateBestPractices({ useCase: null, isConfirmed: false });
      const withoutConfirmation = validateBestPractices({ useCase: 'CLI', isConfirmed: false });
      const complete = validateBestPractices({ useCase: 'OTHER', isConfirmed: true });

      // Assert
      expect(withoutUseCase).toEqual({ useCase: 'Choose a use case.' });
      expect(withoutConfirmation).toEqual({
        confirmation: 'Confirm that you want to create an access key.',
      });
      expect(complete).toEqual({});
    });
  });

  describe('validateDescription', () => {
    it.each([
      ['letters, numbers and the allowed symbols', 'CI deploy: s3/bucket=main +ops@team_1.2-x'],
      ['letters outside ASCII', 'Übung café'],
      ['an empty description', ''],
    ])('should accept %s', (_case, description) => {
      expect(validateDescription(description)).toBeUndefined();
    });

    it.each([
      [
        'a character that is not allowed',
        'deploy!',
        'Use letters, numbers, spaces and _ . : / = + - @ only.',
      ],
      [
        'more than 256 characters',
        'd'.repeat(257),
        'The description can have up to 256 characters.',
      ],
    ])('should reject %s', (_case, description, message) => {
      expect(validateDescription(description)).toBe(message);
    });
  });

  describe('the CSV download', () => {
    it('should hold the console header and the key pair, named after the user', () => {
      // Act
      const csv = buildAccessKeysCsv({ accessKeyId: 'EMULATORKEY', secretAccessKey: 'secret/+' });

      // Assert
      expect(csv).toBe('Access key ID,Secret access key\nEMULATORKEY,secret/+\n');
      expect(accessKeysCsvFileName('developer')).toBe('developer_accessKeys.csv');
    });
  });
});
