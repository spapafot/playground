import { describe, expect, it } from 'vitest';

import type { PasswordPolicy } from '../account-settings/account-settings-api';
import {
  buildCredentialsCsv,
  passwordRequirements,
  validateConsolePassword,
} from './credentials-model';

const STRICT_POLICY: PasswordPolicy = {
  minimumPasswordLength: 12,
  requireUppercaseCharacters: true,
  requireLowercaseCharacters: false,
  requireNumbers: true,
  requireSymbols: false,
  maxPasswordAge: null,
  hardExpiry: false,
  allowUsersToChangePassword: true,
  passwordReusePrevention: null,
};

describe('validateConsolePassword', () => {
  describe('without a password policy', () => {
    it('should accept a password with three kinds of characters', () => {
      expect(validateConsolePassword('Abcdefg1', null)).toBeUndefined();
    });

    it('should refuse a password with only two kinds of characters', () => {
      expect(validateConsolePassword('abcdefg1', null)).toBe(
        'The password must include at least three kinds of characters: uppercase letters, lowercase letters, numbers and symbols.',
      );
    });

    it('should refuse a password shorter than 8 characters', () => {
      expect(validateConsolePassword('Ab1!', null)).toBe(
        'The password must be at least 8 characters long.',
      );
    });
  });

  describe('with a password policy', () => {
    it('should apply its minimum length', () => {
      expect(validateConsolePassword('Abcdefgh1', STRICT_POLICY)).toBe(
        'The password must be at least 12 characters long.',
      );
    });

    it('should apply its character rules', () => {
      expect(validateConsolePassword('abcdefghijk1', STRICT_POLICY)).toBe(
        'The password must include an uppercase letter.',
      );
    });

    it('should list its rules as the constraint', () => {
      expect(passwordRequirements(STRICT_POLICY)).toBe(
        'Must be at least 12 characters long. Must include at least one uppercase letter (A-Z), one number (0-9).',
      );
    });
  });
});

describe('buildCredentialsCsv', () => {
  it('should quote values that hold commas or quotes', () => {
    // Act
    const csv = buildCredentialsCsv({ 'User name': 'dev', 'Console password': 'a,b"c' });

    // Assert
    expect(csv).toBe('User name,Console password\ndev,"a,b""c"\n');
  });
});
