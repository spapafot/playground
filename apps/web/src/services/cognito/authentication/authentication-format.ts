import { DEFAULT_REGION } from '../../../config';
import type { UserPoolDetail } from '../cognito-types';
import type {
  AcrLevel,
  DeviceTrackingMode,
  FirstAuthFactor,
  RecoveryDeliveryMethod,
  VerifiableAttribute,
} from './authentication-types';

/** The emulator runs in one Region, the only choice the SES and SNS Region fields offer. */
export const REGION_OPTION = { value: DEFAULT_REGION, label: 'US East (N. Virginia)' };
/** Cognito's own sender for COGNITO_DEFAULT email. */
export const COGNITO_DEFAULT_FROM_ADDRESS = 'no-reply@verificationemail.com';

export function prefixDomainHost(domain: string): string {
  return `${domain}.auth.${DEFAULT_REGION}.amazoncognito.com`;
}

const SIGN_IN_IDENTIFIER_NAMES: Record<string, string> = {
  email: 'Email',
  phone_number: 'Phone number',
  preferred_username: 'Preferred user name',
};

/** "User name" unless email or phone number replace it, then the alias attributes. */
export function formatSignInOptions(pool: UserPoolDetail): string {
  const names =
    pool.usernameAttributes.length > 0
      ? pool.usernameAttributes
      : ['username', ...pool.aliasAttributes];
  return names
    .map((name) => (name === 'username' ? 'User name' : (SIGN_IN_IDENTIFIER_NAMES[name] ?? name)))
    .join(', ');
}

export const FIRST_AUTH_FACTOR_LABELS: Record<FirstAuthFactor, string> = {
  PASSWORD: 'Password',
  EMAIL_OTP: 'Email message one-time password',
  SMS_OTP: 'SMS message one-time password',
  WEB_AUTHN: 'Passkey',
};

export const FIRST_AUTH_FACTOR_ORDER: readonly FirstAuthFactor[] = [
  'PASSWORD',
  'EMAIL_OTP',
  'SMS_OTP',
  'WEB_AUTHN',
];

export const MFA_ENFORCEMENT_LABELS: Record<UserPoolDetail['mfaConfiguration'], string> = {
  OFF: 'No MFA',
  OPTIONAL: 'Optional MFA',
  ON: 'Require MFA',
};

export const DEVICE_TRACKING_LABELS: Record<DeviceTrackingMode, string> = {
  off: "Don't remember",
  always: 'Always remember',
  'opt-in': 'User opt-in',
};

export function deviceTrackingMode(pool: UserPoolDetail): DeviceTrackingMode {
  if (!pool.deviceConfiguration) return 'off';
  return pool.deviceConfiguration.deviceOnlyRememberedOnUserPrompt ? 'opt-in' : 'always';
}

export const RECOVERY_DELIVERY_LABELS: Record<RecoveryDeliveryMethod, string> = {
  'email-only': 'Email only',
  'sms-only': 'SMS only',
  'email-then-sms': 'Email if available, otherwise SMS',
  'sms-then-email': 'SMS if available, otherwise email',
};

const RECOVERY_METHOD_BY_MECHANISMS: Record<string, RecoveryDeliveryMethod> = {
  verified_email: 'email-only',
  verified_phone_number: 'sms-only',
  'verified_email,verified_phone_number': 'email-then-sms',
  'verified_phone_number,verified_email': 'sms-then-email',
};

/** Null when only administrators recover accounts (admin_only) or the setting is unknown. */
export function recoveryDeliveryMethod(pool: UserPoolDetail): RecoveryDeliveryMethod | null {
  const key = pool.accountRecovery.map((mechanism) => mechanism.name).join(',');
  return RECOVERY_METHOD_BY_MECHANISMS[key] ?? null;
}

export const ACR_LEVELS: readonly AcrLevel[] = ['1', '2', '3', '4'];

export function defaultAcrValue(level: AcrLevel): string {
  return `urn:cognito:loa:${level}`;
}

/** The console's three choices for which attributes Cognito verifies. */
export type AttributesToVerifyOption = 'email' | 'phone_number' | 'phone_number-or-email';

export const ATTRIBUTES_TO_VERIFY_LABELS: Record<AttributesToVerifyOption, string> = {
  email: 'Send email message, verify email address',
  phone_number: 'Send SMS message, verify phone number',
  'phone_number-or-email':
    'Send SMS message if phone number is available, otherwise send email message',
};

export const ATTRIBUTES_BY_VERIFY_OPTION: Record<AttributesToVerifyOption, VerifiableAttribute[]> =
  {
    email: ['email'],
    phone_number: ['phone_number'],
    'phone_number-or-email': ['email', 'phone_number'],
  };

export function attributesToVerifyOption(
  autoVerifiedAttributes: readonly string[],
): AttributesToVerifyOption | null {
  const hasEmail = autoVerifiedAttributes.includes('email');
  const hasPhone = autoVerifiedAttributes.includes('phone_number');
  if (hasEmail && hasPhone) return 'phone_number-or-email';
  if (hasPhone) return 'phone_number';
  return hasEmail ? 'email' : null;
}

export const VERIFIABLE_ATTRIBUTE_LABELS: Record<VerifiableAttribute, string> = {
  email: 'Email address',
  phone_number: 'Phone number',
};

/** The FROM address and sender name, from "Name <address>", the address, or the SES identity. */
export function parseFromAddress(
  from: string | null,
  sourceArn: string | null,
): { address: string | null; senderName: string | null } {
  const [, name, address] = from?.match(/^(.*)<([^>]+)>\s*$/) ?? [];
  if (address) return { address: address.trim(), senderName: name?.trim() || null };
  if (from) return { address: from.trim(), senderName: null };
  const identity = sourceArn?.split(':identity/')[1];
  return { address: identity ?? null, senderName: null };
}

/** "Yes" / "No", as the console's key-value pairs show booleans. */
export function formatYesNo(value: boolean): string {
  return value ? 'Yes' : 'No';
}

export function formatEnabled(value: boolean): string {
  return value ? 'Enabled' : 'Disabled';
}
