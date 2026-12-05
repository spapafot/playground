import type { PasswordPolicy } from '../cognito-types';

/** The characters Cognito counts as special in a password. */
const SPECIAL_CHARACTERS = new Set('^$*.[]{}()?-"!@#%&/\\,><\':;|_~`+= ');

interface Requirement {
  applies: (policy: PasswordPolicy) => boolean;
  isMet: (password: string) => boolean;
  /** Worded like the console's "Password requirements" list. */
  text: string;
}

const REQUIREMENTS: readonly Requirement[] = [
  {
    applies: (policy) => policy.requireNumbers,
    isMet: (password) => /\d/.test(password),
    text: 'Contains at least 1 number',
  },
  {
    applies: (policy) => policy.requireSymbols,
    isMet: (password) => [...password].some((character) => SPECIAL_CHARACTERS.has(character)),
    text: 'Contains at least 1 special character',
  },
  {
    applies: (policy) => policy.requireUppercase,
    isMet: (password) => /\p{Lu}/u.test(password),
    text: 'Contains at least 1 uppercase letter',
  },
  {
    applies: (policy) => policy.requireLowercase,
    isMet: (password) => /\p{Ll}/u.test(password),
    text: 'Contains at least 1 lowercase letter',
  },
];

function lengthText(policy: PasswordPolicy): string {
  return `Contains at least ${policy.minimumLength} characters`;
}

/** Every rule of the policy, for the password field's constraint text. */
export function describePasswordPolicy(policy: PasswordPolicy): string {
  const rules = [
    lengthText(policy),
    ...REQUIREMENTS.filter((rule) => rule.applies(policy)).map((rule) => rule.text),
  ];
  return `${rules.join('. ')}.`;
}

/** The rules the password breaks; empty when the pool accepts it. */
export function findPasswordPolicyViolations(password: string, policy: PasswordPolicy): string[] {
  const violations: string[] = [];
  if ([...password].length < policy.minimumLength) violations.push(lengthText(policy));
  for (const rule of REQUIREMENTS) {
    if (rule.applies(policy) && !rule.isMet(password)) violations.push(rule.text);
  }
  return violations;
}

/** The field error for a password the policy refuses, or undefined when it is accepted. */
export function validatePassword(password: string, policy: PasswordPolicy): string | undefined {
  if (password === '') return 'Enter a password.';
  const violations = findPasswordPolicyViolations(password, policy);
  if (violations.length === 0) return undefined;
  return `The password must meet the password policy: ${violations.join(', ').toLowerCase()}.`;
}
