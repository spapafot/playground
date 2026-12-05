import { describe, expect, it } from 'vitest';

import type { PasswordPolicy } from '../cognito-types';
import {
  describePasswordPolicy,
  findPasswordPolicyViolations,
  validatePassword,
} from './password-policy';

const STRICT_POLICY: PasswordPolicy = {
  minimumLength: 8,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSymbols: true,
  temporaryPasswordValidityDays: 7,
  passwordHistorySize: null,
};

const LENIENT_POLICY: PasswordPolicy = {
  ...STRICT_POLICY,
  minimumLength: 6,
  requireUppercase: false,
  requireLowercase: false,
  requireNumbers: false,
  requireSymbols: false,
};

describe('password policy', () => {
  it('should accept a password that meets every rule', () => {
    expect(findPasswordPolicyViolations('Passw0rd!', STRICT_POLICY)).toEqual([]);
    expect(validatePassword('Passw0rd!', STRICT_POLICY)).toBeUndefined();
  });

  it('should list each rule a weak password breaks', () => {
    expect(findPasswordPolicyViolations('short', STRICT_POLICY)).toEqual([
      'Contains at least 8 characters',
      'Contains at least 1 number',
      'Contains at least 1 special character',
      'Contains at least 1 uppercase letter',
    ]);
  });

  it('should only check the rules the pool turns on', () => {
    expect(validatePassword('simple', LENIENT_POLICY)).toBeUndefined();
    expect(validatePassword('tiny', LENIENT_POLICY)).toBe(
      'The password must meet the password policy: contains at least 6 characters.',
    );
  });

  it('should ask for a password when the field is empty', () => {
    expect(validatePassword('', STRICT_POLICY)).toBe('Enter a password.');
  });

  it('should describe the policy for the constraint text', () => {
    expect(describePasswordPolicy(LENIENT_POLICY)).toBe('Contains at least 6 characters.');
    expect(describePasswordPolicy(STRICT_POLICY)).toBe(
      'Contains at least 8 characters. Contains at least 1 number. Contains at least 1 special ' +
        'character. Contains at least 1 uppercase letter. Contains at least 1 lowercase letter.',
    );
  });
});
