import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import type { PasswordPolicy } from './account-settings-api';

export const MIN_PASSWORD_LENGTH = 6;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_PASSWORD_AGE_DAYS = 1095;
export const MAX_REMEMBERED_PASSWORDS = 24;
const CUSTOM_DEFAULT_LENGTH = 8;
const CUSTOM_DEFAULT_AGE_DAYS = 90;
const CUSTOM_DEFAULT_REMEMBERED = 5;

/** The console's wording of the rules IAM applies without a password policy. */
export const IAM_DEFAULT_RULES = [
  'Minimum password length is 8 characters',
  'Include a minimum of three of the following mix of character types: uppercase, lowercase, ' +
    'numbers, and non-alphanumeric character symbols',
  'Must not be identical to your AWS account name or email address',
];

export const SYMBOLS_TEXT = "! @ # $ % ^ & * ( ) _ + - = [ ] { } | '";

export interface PasswordPolicyForm {
  mode: 'default' | 'custom';
  minimumLength: string;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumbers: boolean;
  requireSymbols: boolean;
  expirePasswords: boolean;
  maxPasswordAge: string;
  hardExpiry: boolean;
  allowUsersToChangePassword: boolean;
  preventReuse: boolean;
  rememberedPasswords: string;
}

export type PasswordPolicyErrors = Partial<
  Record<'minimumLength' | 'maxPasswordAge' | 'rememberedPasswords', string>
>;

export function toPasswordPolicyForm(policy: PasswordPolicy | null): PasswordPolicyForm {
  return {
    mode: policy ? 'custom' : 'default',
    minimumLength: String(policy?.minimumPasswordLength ?? CUSTOM_DEFAULT_LENGTH),
    requireUppercase: policy?.requireUppercaseCharacters ?? false,
    requireLowercase: policy?.requireLowercaseCharacters ?? false,
    requireNumbers: policy?.requireNumbers ?? false,
    requireSymbols: policy?.requireSymbols ?? false,
    expirePasswords: policy?.maxPasswordAge != null,
    maxPasswordAge: String(policy?.maxPasswordAge ?? CUSTOM_DEFAULT_AGE_DAYS),
    hardExpiry: policy?.hardExpiry ?? false,
    allowUsersToChangePassword: policy?.allowUsersToChangePassword ?? false,
    preventReuse: policy?.passwordReusePrevention != null,
    rememberedPasswords: String(policy?.passwordReusePrevention ?? CUSTOM_DEFAULT_REMEMBERED),
  };
}

/** The user's changes, put into the policy as somebody else saved it meanwhile. */
export function reapplyPasswordPolicyEdits(
  opened: PasswordPolicyForm,
  current: PasswordPolicyForm,
  reopened: PasswordPolicyForm,
): PasswordPolicyForm {
  // A policy that was deleted meanwhile is saved again as the form shows it
  if (reopened.mode === 'default') return current;
  return reapplyFields(opened, current, reopened, [
    ['expirePasswords', 'maxPasswordAge', 'hardExpiry'],
    ['preventReuse', 'rememberedPasswords'],
  ]);
}

/** What the fields say, to name the stored values that a save replaces. */
export function describePasswordPolicyForm(form: PasswordPolicyForm): FieldTexts {
  const yesOrNo = (isRequired: boolean) => (isRequired ? 'Yes' : 'No');
  return {
    'Password minimum length': form.minimumLength,
    'Uppercase letter': yesOrNo(form.requireUppercase),
    'Lowercase letter': yesOrNo(form.requireLowercase),
    Number: yesOrNo(form.requireNumbers),
    'Non-alphanumeric character': yesOrNo(form.requireSymbols),
    'Expire passwords in day(s)': form.expirePasswords ? form.maxPasswordAge : '',
    'Password expiration requires administrator reset': yesOrNo(
      form.expirePasswords && form.hardExpiry,
    ),
    'Allow users to change their own password': yesOrNo(form.allowUsersToChangePassword),
    'Remember password(s)': form.preventReuse ? form.rememberedPasswords : '',
  };
}

function rangeError(value: string, min: number, max: number): string | undefined {
  const number = Number(value);
  if (value.trim() === '' || !Number.isInteger(number) || number < min || number > max) {
    return `Enter a whole number from ${min} to ${max}.`;
  }
  return undefined;
}

export function validatePasswordPolicyForm(form: PasswordPolicyForm): PasswordPolicyErrors {
  if (form.mode === 'default') return {};
  const errors: PasswordPolicyErrors = {
    minimumLength: rangeError(form.minimumLength, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH),
    maxPasswordAge: form.expirePasswords
      ? rangeError(form.maxPasswordAge, 1, MAX_PASSWORD_AGE_DAYS)
      : undefined,
    rememberedPasswords: form.preventReuse
      ? rangeError(form.rememberedPasswords, 1, MAX_REMEMBERED_PASSWORDS)
      : undefined,
  };
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message));
}

/** Null stands for the IAM default; call after validatePasswordPolicyForm found no errors. */
export function toPasswordPolicy(form: PasswordPolicyForm): PasswordPolicy | null {
  if (form.mode === 'default') return null;
  return {
    minimumPasswordLength: Number(form.minimumLength),
    requireUppercaseCharacters: form.requireUppercase,
    requireLowercaseCharacters: form.requireLowercase,
    requireNumbers: form.requireNumbers,
    requireSymbols: form.requireSymbols,
    maxPasswordAge: form.expirePasswords ? Number(form.maxPasswordAge) : null,
    hardExpiry: form.expirePasswords && form.hardExpiry,
    allowUsersToChangePassword: form.allowUsersToChangePassword,
    passwordReusePrevention: form.preventReuse ? Number(form.rememberedPasswords) : null,
  };
}

/** The rules of a custom policy, one sentence each, as the Account settings page lists them. */
export function describePasswordPolicy(policy: PasswordPolicy): string[] {
  const rules = [`Minimum password length is ${policy.minimumPasswordLength} characters`];
  if (policy.requireUppercaseCharacters) {
    rules.push('Require at least one uppercase letter from the Latin alphabet (A-Z)');
  }
  if (policy.requireLowercaseCharacters) {
    rules.push('Require at least one lowercase letter from the Latin alphabet (a-z)');
  }
  if (policy.requireNumbers) rules.push('Require at least one number');
  if (policy.requireSymbols) {
    rules.push(`Require at least one non-alphanumeric character (${SYMBOLS_TEXT})`);
  }
  if (policy.maxPasswordAge === null) {
    rules.push('Never expire password');
  } else {
    rules.push(`Password expires in ${policy.maxPasswordAge} day(s)`);
    if (policy.hardExpiry) rules.push('Password expiration requires administrator reset');
  }
  if (policy.allowUsersToChangePassword) rules.push('Allow users to change their own password');
  if (policy.passwordReusePrevention !== null) {
    rules.push(`Remember last ${policy.passwordReusePrevention} password(s) and prevent reuse`);
  }
  return rules;
}
