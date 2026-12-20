import { describe, expect, it } from 'vitest';

import type { PasswordPolicy } from './account-settings-api';
import {
  describePasswordPolicy,
  toPasswordPolicy,
  toPasswordPolicyForm,
  validatePasswordPolicyForm,
} from './password-policy-model';

const POLICY: PasswordPolicy = {
  minimumPasswordLength: 12,
  requireUppercaseCharacters: true,
  requireLowercaseCharacters: false,
  requireNumbers: true,
  requireSymbols: false,
  maxPasswordAge: 90,
  hardExpiry: true,
  allowUsersToChangePassword: true,
  passwordReusePrevention: 5,
};

describe('password policy model', () => {
  it('should give back the same policy after a round trip through the form', () => {
    const form = toPasswordPolicyForm(POLICY);

    expect(form.mode).toBe('custom');
    expect(toPasswordPolicy(form)).toEqual(POLICY);
  });

  it('should stand for the IAM default with null', () => {
    const form = toPasswordPolicyForm(null);

    expect(form.mode).toBe('default');
    expect(toPasswordPolicy(form)).toBeNull();
  });

  it('should drop the expiry, its reset and the reuse count when they are turned off', () => {
    const form = { ...toPasswordPolicyForm(POLICY), expirePasswords: false, preventReuse: false };

    expect(toPasswordPolicy(form)).toMatchObject({
      maxPasswordAge: null,
      hardExpiry: false,
      passwordReusePrevention: null,
    });
  });

  it('should report every number out of range with its own message', () => {
    const form = {
      ...toPasswordPolicyForm(POLICY),
      minimumLength: '5',
      maxPasswordAge: '1096',
      rememberedPasswords: '1.5',
    };

    expect(validatePasswordPolicyForm(form)).toEqual({
      minimumLength: 'Enter a whole number from 6 to 128.',
      maxPasswordAge: 'Enter a whole number from 1 to 1095.',
      rememberedPasswords: 'Enter a whole number from 1 to 24.',
    });
  });

  it('should not check the numbers of the settings that are off', () => {
    const form = {
      ...toPasswordPolicyForm(POLICY),
      expirePasswords: false,
      maxPasswordAge: '',
      preventReuse: false,
      rememberedPasswords: '',
    };

    expect(validatePasswordPolicyForm(form)).toEqual({});
  });

  it('should describe a custom policy in the console sentences', () => {
    expect(describePasswordPolicy(POLICY)).toEqual([
      'Minimum password length is 12 characters',
      'Require at least one uppercase letter from the Latin alphabet (A-Z)',
      'Require at least one number',
      'Password expires in 90 day(s)',
      'Password expiration requires administrator reset',
      'Allow users to change their own password',
      'Remember last 5 password(s) and prevent reuse',
    ]);
  });
});
