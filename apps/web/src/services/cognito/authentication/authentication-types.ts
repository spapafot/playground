/** Shapes of the authentication area's API; mirrors apps/api/src/services/cognito/authentication. */

import type { MfaConfiguration } from '../cognito-types';

export type UserVerification = 'preferred' | 'required';

export interface MfaConfigDetail {
  mfaConfiguration: MfaConfiguration;
  authenticatorAppsEnabled: boolean;
  /** The emulator offers SMS MFA whenever the pool has an SMS configuration. */
  smsEnabled: boolean;
  smsAuthenticationMessage: string | null;
  emailEnabled: boolean;
  emailMessage: string | null;
  emailSubject: string | null;
  webAuthn: {
    relyingPartyId: string | null;
    userVerification: UserVerification;
  } | null;
}

export type EmailSettings =
  | { sendingAccount: 'COGNITO_DEFAULT'; replyToEmailAddress: string | null }
  | {
      sendingAccount: 'DEVELOPER';
      fromEmailAddress: string;
      fromSenderName: string | null;
      replyToEmailAddress: string | null;
      configurationSet: string | null;
    };

export interface SmsSettings {
  role: { type: 'existing'; arn: string } | { type: 'new'; name: string };
  externalId: string;
  snsRegion: string;
}

export interface PasswordPolicySettings {
  minimumLength: number;
  requireNumbers: boolean;
  requireSymbols: boolean;
  requireUppercase: boolean;
  requireLowercase: boolean;
  temporaryPasswordValidityDays: number;
  passwordHistorySize: number | null;
}

export interface PasskeySettings {
  userVerification: UserVerification;
  relyingPartyId: string;
}

export type FirstAuthFactor = 'PASSWORD' | 'EMAIL_OTP' | 'SMS_OTP' | 'WEB_AUTHN';

export interface MfaSettings {
  enforcement: MfaConfiguration;
  authenticatorApps: boolean;
  email: boolean;
}

export type DeviceTrackingMode = 'off' | 'always' | 'opt-in';

export interface DeviceTrackingSettings {
  mode: DeviceTrackingMode;
  challengeRequiredOnNewDevice: boolean;
}

export type RecoveryDeliveryMethod =
  'email-only' | 'sms-only' | 'email-then-sms' | 'sms-then-email';

export type AccountRecoverySettings =
  { enabled: false } | { enabled: true; deliveryMethod: RecoveryDeliveryMethod };

export type AcrLevel = '1' | '2' | '3' | '4';
export type AcrLevelValues = Partial<Record<AcrLevel, string>>;

export type VerifiableAttribute = 'email' | 'phone_number';

export interface AttributeVerificationSettings {
  attributesToVerify: VerifiableAttribute[];
  attributesRequireVerificationBeforeUpdate: VerifiableAttribute[];
}

export type CustomAttributeType = 'String' | 'Number' | 'DateTime' | 'Boolean';

export interface CustomAttributeInput {
  name: string;
  dataType: CustomAttributeType;
  mutable: boolean;
  minimum: string | null;
  maximum: string | null;
}

export type VerificationType = 'CONFIRM_WITH_CODE' | 'CONFIRM_WITH_LINK';

export interface VerificationMessageSettings {
  defaultEmailOption: VerificationType;
  emailSubject: string | null;
  emailMessage: string | null;
  emailSubjectByLink: string | null;
  emailMessageByLink: string | null;
  smsMessage: string;
}

export interface InvitationMessageSettings {
  emailSubject: string;
  emailMessage: string;
  smsMessage: string;
}
