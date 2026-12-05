import type { PasswordPolicy, UserPoolDetail } from '../../cognito-types';
import { validatePassword } from '../password-policy';
import type { CreateUserInput } from '../users-groups-types';

const HTTP_CONFLICT = 409;
const MAX_USER_NAME_LENGTH = 128;
/** Cognito's user name pattern: letters, marks, symbols, numbers and punctuation, no spaces. */
const USER_NAME_PATTERN = /^[\p{L}\p{M}\p{S}\p{N}\p{P}]+$/u;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+$/;
/** E.164: a plus sign, then up to 15 digits. */
const PHONE_NUMBER_PATTERN = /^\+[1-9]\d{1,14}$/;

export type Invitation = CreateUserInput['invitation'];
export type PasswordChoice = 'generate' | 'set';

export interface CreateUserForm {
  invitation: Invitation;
  userName: string;
  email: string;
  emailVerified: boolean;
  phoneNumber: string;
  phoneNumberVerified: boolean;
  passwordChoice: PasswordChoice;
  password: string;
}

export const EMPTY_CREATE_USER_FORM: CreateUserForm = {
  invitation: 'NONE',
  userName: '',
  email: '',
  emailVerified: false,
  phoneNumber: '',
  phoneNumberVerified: false,
  passwordChoice: 'generate',
  password: '',
};

export type CreateUserField = 'userName' | 'email' | 'phoneNumber' | 'password';
export type CreateUserErrors = Partial<Record<CreateUserField, string>>;

/** What the pool's sign-in identifiers and required attributes ask the form for. */
export interface SignInFields {
  /** Pools without username attributes sign in with a user name of the user's choice. */
  hasUserName: boolean;
  emailIsIdentifier: boolean;
  phoneIsIdentifier: boolean;
  emailRequired: boolean;
  phoneRequired: boolean;
}

function isRequiredAttribute(pool: UserPoolDetail, name: string): boolean {
  return pool.schemaAttributes.some((attribute) => attribute.name === name && attribute.required);
}

export function signInFieldsOf(pool: UserPoolDetail, invitation: Invitation): SignInFields {
  const emailIsIdentifier = pool.usernameAttributes.includes('email');
  const phoneIsIdentifier = pool.usernameAttributes.includes('phone_number');
  return {
    hasUserName: pool.usernameAttributes.length === 0,
    emailIsIdentifier,
    phoneIsIdentifier,
    emailRequired:
      (emailIsIdentifier && !phoneIsIdentifier) ||
      isRequiredAttribute(pool, 'email') ||
      invitation === 'EMAIL',
    phoneRequired:
      (phoneIsIdentifier && !emailIsIdentifier) || isRequiredAttribute(pool, 'phone_number'),
  };
}

function validateUserName(userName: string): string | undefined {
  if (userName === '') return 'Enter a user name.';
  if (userName.length > MAX_USER_NAME_LENGTH) {
    return `User names can have up to ${MAX_USER_NAME_LENGTH} characters.`;
  }
  if (!USER_NAME_PATTERN.test(userName)) {
    return 'User names can contain letters, numbers, symbols and punctuation, but no spaces.';
  }
  return undefined;
}

function validateEmail(email: string, required: boolean): string | undefined {
  if (email === '') return required ? 'Enter an email address.' : undefined;
  return EMAIL_PATTERN.test(email) ? undefined : 'Enter a valid email address.';
}

function validatePhoneNumber(phoneNumber: string, required: boolean): string | undefined {
  if (phoneNumber === '') return required ? 'Enter a phone number.' : undefined;
  return PHONE_NUMBER_PATTERN.test(phoneNumber)
    ? undefined
    : 'Enter the phone number with a plus sign and country code, for example +12065551212.';
}

export function validateCreateUserForm(
  form: CreateUserForm,
  fields: SignInFields,
  policy: PasswordPolicy,
): CreateUserErrors {
  const email = form.email.trim();
  const phoneNumber = form.phoneNumber.trim();
  const errors: CreateUserErrors = {
    userName: fields.hasUserName ? validateUserName(form.userName.trim()) : undefined,
    email: validateEmail(email, fields.emailRequired),
    phoneNumber: validatePhoneNumber(phoneNumber, fields.phoneRequired),
    password: form.passwordChoice === 'set' ? validatePassword(form.password, policy) : undefined,
  };
  // A pool that signs in with either one needs at least one of them
  if (fields.emailIsIdentifier && fields.phoneIsIdentifier && email === '' && phoneNumber === '') {
    errors.email = 'Enter an email address or a phone number.';
  }
  return errors;
}

export function hasErrors(errors: CreateUserErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

/** An email or phone pool's user name is the identifier itself; Cognito makes it the sub. */
export function toCreateUserInput(form: CreateUserForm, fields: SignInFields): CreateUserInput {
  const email = form.email.trim();
  const phoneNumber = form.phoneNumber.trim();
  const identifier = fields.emailIsIdentifier && email !== '' ? email : phoneNumber;
  return {
    userName: fields.hasUserName ? form.userName.trim() : identifier,
    ...(email ? { email, emailVerified: form.emailVerified } : {}),
    ...(phoneNumber ? { phoneNumber, phoneNumberVerified: form.phoneNumberVerified } : {}),
    invitation: form.invitation,
    ...(form.passwordChoice === 'set' ? { temporaryPassword: form.password } : {}),
  };
}

/** The field a duplicate belongs under: the user name, or the identifier that replaced it. */
export function conflictField(fields: SignInFields, input: CreateUserInput): CreateUserField {
  if (fields.hasUserName) return 'userName';
  return fields.emailIsIdentifier && input.email ? 'email' : 'phoneNumber';
}

export function isConflict(status: number): boolean {
  return status === HTTP_CONFLICT;
}
