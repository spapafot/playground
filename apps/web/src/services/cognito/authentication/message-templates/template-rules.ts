/**
 * The placeholders and lengths Cognito requires in its message templates. The emulator checks
 * the verification and MFA messages; it does not check the invitation's placeholders (probed),
 * but Cognito does, so the form asks for them too.
 */

export const CODE_PLACEHOLDER = '{####}';
export const USERNAME_PLACEHOLDER = '{username}';
export const LINK_PLACEHOLDER_EXAMPLE = '{##Verify Email##}';
/** {##<link text>##}: the link text cannot be empty. */
const LINK_PLACEHOLDER_PATTERN = /\{##[^{}]+?##\}/;

const MAX_SUBJECT_LENGTH = 140;
const MIN_MESSAGE_LENGTH = 6;
const MAX_EMAIL_MESSAGE_LENGTH = 20000;
const MAX_SMS_MESSAGE_LENGTH = 140;

/** Cognito's messages for a pool that has none of its own. */
export const DEFAULT_TEMPLATES = {
  verificationEmailSubject: 'Your verification code',
  verificationEmailMessage: `Your verification code is ${CODE_PLACEHOLDER}.`,
  verificationLinkSubject: 'Your verification link',
  verificationLinkMessage: `Please click the link below to verify your email address. ${LINK_PLACEHOLDER_EXAMPLE}`,
  verificationSmsMessage: `Your verification code is ${CODE_PLACEHOLDER}.`,
  invitationEmailSubject: 'Your temporary password',
  invitationEmailMessage: `Your username is ${USERNAME_PLACEHOLDER} and temporary password is ${CODE_PLACEHOLDER}.`,
  invitationSmsMessage: `Your username is ${USERNAME_PLACEHOLDER} and temporary password is ${CODE_PLACEHOLDER}.`,
  mfaSmsMessage: `Your authentication code is ${CODE_PLACEHOLDER}.`,
} as const;

export const SUBJECT_CONSTRAINT = `Up to ${MAX_SUBJECT_LENGTH} characters.`;

export function validateSubject(value: string): string | undefined {
  if (value.trim() === '') return 'Enter a subject.';
  return value.length > MAX_SUBJECT_LENGTH ? SUBJECT_CONSTRAINT : undefined;
}

function validateLength(value: string, maximum: number): string | undefined {
  if (value.length < MIN_MESSAGE_LENGTH || value.length > maximum) {
    return `Enter ${MIN_MESSAGE_LENGTH} to ${maximum} characters.`;
  }
  return undefined;
}

function missingPlaceholders(value: string, placeholders: readonly string[]): string | undefined {
  const missing = placeholders.filter((placeholder) => !value.includes(placeholder));
  return missing.length > 0 ? `The message must contain ${missing.join(' and ')}.` : undefined;
}

export function validateEmailCodeMessage(value: string): string | undefined {
  return (
    validateLength(value, MAX_EMAIL_MESSAGE_LENGTH) ??
    missingPlaceholders(value, [CODE_PLACEHOLDER])
  );
}

export function validateEmailLinkMessage(value: string): string | undefined {
  const lengthError = validateLength(value, MAX_EMAIL_MESSAGE_LENGTH);
  if (lengthError) return lengthError;
  return LINK_PLACEHOLDER_PATTERN.test(value)
    ? undefined
    : `The message must contain a link placeholder such as ${LINK_PLACEHOLDER_EXAMPLE}.`;
}

export function validateSmsCodeMessage(value: string): string | undefined {
  return (
    validateLength(value, MAX_SMS_MESSAGE_LENGTH) ?? missingPlaceholders(value, [CODE_PLACEHOLDER])
  );
}

export function validateInvitationEmailMessage(value: string): string | undefined {
  return (
    validateLength(value, MAX_EMAIL_MESSAGE_LENGTH) ??
    missingPlaceholders(value, [USERNAME_PLACEHOLDER, CODE_PLACEHOLDER])
  );
}

export function validateInvitationSmsMessage(value: string): string | undefined {
  return (
    validateLength(value, MAX_SMS_MESSAGE_LENGTH) ??
    missingPlaceholders(value, [USERNAME_PLACEHOLDER, CODE_PLACEHOLDER])
  );
}

export const EMAIL_MESSAGE_CONSTRAINT = `${MIN_MESSAGE_LENGTH} to ${MAX_EMAIL_MESSAGE_LENGTH} characters. HTML tags are allowed.`;
export const SMS_MESSAGE_CONSTRAINT = `${MIN_MESSAGE_LENGTH} to ${MAX_SMS_MESSAGE_LENGTH} characters.`;
