import { describe, expect, it } from 'vitest';

import {
  buildImportInput,
  emptyImportDraft,
  hasImportErrors,
  validateImport,
} from './import-model';

const NOW = Date.parse('2026-12-01T00:00:00Z');
const keyFile = new File([new Uint8Array([1, 2, 3])], 'key.bin');

describe('validateImport', () => {
  it('should ask for a file', () => {
    // Act
    const errors = validateImport(emptyImportDraft('EXISTING_KEY_MATERIAL'), NOW);

    // Assert
    expect(errors.file).toBe('Choose a key material file.');
    expect(hasImportErrors(errors)).toBe(true);
  });

  it.each([
    [{ date: '', time: '' }, 'Enter the expiration date and time.'],
    [{ date: '2026-11-30', time: '00:00:00' }, 'The expiration date must be in the future.'],
    [{ date: '2027-12-31', time: '00:00:00' }, 'The expiration date must be within 365 days.'],
    [{ date: '2027-06-01', time: '12:00:00' }, null],
  ])('should check the expiration %j', (expiresAt, message) => {
    // Arrange
    const draft = {
      ...emptyImportDraft('EXISTING_KEY_MATERIAL'),
      file: keyFile,
      expiration: 'expires' as const,
      expiresAt,
    };

    // Act
    const errors = validateImport(draft, NOW);

    // Assert
    expect(errors.expiresAt).toBe(message);
  });

  it('should refuse a description with characters KMS does not allow', () => {
    // Arrange
    const draft = { ...emptyImportDraft('NEW_KEY_MATERIAL'), file: keyFile, description: 'a&b' };

    // Act
    const errors = validateImport(draft, NOW);

    // Assert
    expect(errors.description).toBe(
      'Use only letters, numbers, spaces and these characters: : / _ . -',
    );
  });
});

describe('buildImportInput', () => {
  it('should send the file as base64 and the expiration in UTC', async () => {
    // Arrange
    const draft = {
      ...emptyImportDraft('NEW_KEY_MATERIAL' as const),
      file: keyFile,
      description: ' second ',
      expiration: 'expires' as const,
      expiresAt: { date: '2027-06-01', time: '12:00:00' },
    };

    // Act
    const input = await buildImportInput(draft, true);

    // Assert
    expect(input).toEqual({
      material: 'AQID',
      expiresAt: '2027-06-01T12:00:00Z',
      importType: 'NEW_KEY_MATERIAL',
      description: 'second',
    });
  });

  it('should leave out the description for keys that take none', async () => {
    // Arrange
    const draft = { ...emptyImportDraft('EXISTING_KEY_MATERIAL'), file: keyFile, description: 'x' };

    // Act
    const input = await buildImportInput(draft, false);

    // Assert
    expect(input).toEqual({
      material: 'AQID',
      expiresAt: null,
      importType: 'EXISTING_KEY_MATERIAL',
    });
  });
});
