import type { PasswordPolicy } from '../account-settings/account-settings-api';
import { SYMBOLS_TEXT } from '../account-settings/password-policy-model';

/** IAM's rules when the account has no password policy of its own. */
const DEFAULT_MINIMUM_LENGTH = 8;
const DEFAULT_REQUIRED_CHARACTER_TYPES = 3;
const SYMBOL_PATTERN = /[!@#$%^&*()_+\-=[\]{}|']/;
const CHARACTER_TYPES = [/[A-Z]/, /[a-z]/, /\d/, SYMBOL_PATTERN];
const CSV_SPECIAL_CHARACTERS = /[",\r\n]/;

export const DEFAULT_PASSWORD_REQUIREMENTS =
  `Must be at least ${DEFAULT_MINIMUM_LENGTH} characters long. Must include at least three of ` +
  'the following mix of character types: uppercase letters (A-Z), lowercase letters (a-z), ' +
  `numbers (0-9), and symbols ${SYMBOLS_TEXT}`;

/** The constraint text under "Custom password". */
export function passwordRequirements(policy: PasswordPolicy | null): string {
  if (policy === null) return DEFAULT_PASSWORD_REQUIREMENTS;
  const kinds = [
    policy.requireUppercaseCharacters && 'one uppercase letter (A-Z)',
    policy.requireLowercaseCharacters && 'one lowercase letter (a-z)',
    policy.requireNumbers && 'one number (0-9)',
    policy.requireSymbols && `one symbol (${SYMBOLS_TEXT})`,
  ].filter((kind): kind is string => typeof kind === 'string');
  const length = `Must be at least ${policy.minimumPasswordLength} characters long.`;
  return kinds.length === 0 ? length : `${length} Must include at least ${kinds.join(', ')}.`;
}

/** Checks a custom console password against the account's password policy, or IAM's default. */
export function validateConsolePassword(
  password: string,
  policy: PasswordPolicy | null,
): string | undefined {
  if (!password) return 'Enter a password.';
  if (policy === null) {
    if (password.length < DEFAULT_MINIMUM_LENGTH) {
      return `The password must be at least ${DEFAULT_MINIMUM_LENGTH} characters long.`;
    }
    const typeCount = CHARACTER_TYPES.filter((pattern) => pattern.test(password)).length;
    if (typeCount < DEFAULT_REQUIRED_CHARACTER_TYPES) {
      return 'The password must include at least three kinds of characters: uppercase letters, lowercase letters, numbers and symbols.';
    }
    return undefined;
  }
  if (password.length < policy.minimumPasswordLength) {
    return `The password must be at least ${policy.minimumPasswordLength} characters long.`;
  }
  if (policy.requireUppercaseCharacters && !/[A-Z]/.test(password)) {
    return 'The password must include an uppercase letter.';
  }
  if (policy.requireLowercaseCharacters && !/[a-z]/.test(password)) {
    return 'The password must include a lowercase letter.';
  }
  if (policy.requireNumbers && !/\d/.test(password)) return 'The password must include a number.';
  if (policy.requireSymbols && !SYMBOL_PATTERN.test(password)) {
    return 'The password must include a symbol.';
  }
  return undefined;
}

function csvField(value: string): string {
  return CSV_SPECIAL_CHARACTERS.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** A header row and one value row, as the console's "Download .csv file" saves credentials. */
export function buildCredentialsCsv(columns: Record<string, string>): string {
  const header = Object.keys(columns).map(csvField).join(',');
  const values = Object.values(columns).map(csvField).join(',');
  return `${header}\n${values}\n`;
}
