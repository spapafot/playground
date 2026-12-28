/** Shapes of the authentication area's API; mirrors apps/api/src/services/cognito/authentication. */

import type {
  EmailSender,
  MfaConfiguration,
  SmsConfiguration,
  SmsSendingService,
} from '../cognito-types';

export type UserVerification = 'preferred' | 'required';

export interface SessionTracking {
  isEnabled: boolean;
  /** Token sessions only. A sign-in above the limit ends the least recently used one. */
  maxSessionsPerUser: number;
}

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

/**
 * The settings of a form. Its save sends a Partial of them: what the user changed. The API keeps
 * the rest.
 */
export interface EmailSettings {
  sendingAccount: 'COGNITO_DEFAULT' | 'DEVELOPER';
  /** Only with the whole sender: the identity that the pool had when the form was opened. */
  sourceArn: string;
  fromEmailAddress: string;
  fromSenderName: string | null;
  replyToEmailAddress: string | null;
  configurationSet: string | null;
}

/** loaded: the sender that the form was opened with, when the change is about the sender. */
export type EmailChange = Partial<EmailSettings> & { loaded?: EmailSender };

export interface SmsSettings {
  sendingService: SmsSendingService;
  role: { type: 'existing'; arn: string } | { type: 'new'; name: string };
  externalId: string;
  snsRegion: string;
  originationIdentity: string | null;
  configurationSet: string | null;
  indiaEntityId: string | null;
  indiaTemplateId: string | null;
}

/** loaded: the configuration that the form was opened with, null for none. */
export type SmsChange = Partial<SmsSettings> & { loaded: SmsConfiguration | null };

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

export interface SignInFactorsChange {
  allowedFirstAuthFactors: FirstAuthFactor[];
  /** The factors that the form was opened with; others that the pool has stay. */
  loaded: FirstAuthFactor[];
}

export interface MfaSettings {
  enforcement: MfaConfiguration;
  authenticatorApps: boolean;
  email: boolean;
}

/** loaded: the settings that the form was opened with. */
export type MfaChange = Partial<MfaSettings> & { loaded: MfaSettings };

export type DeviceTrackingMode = 'off' | 'always' | 'opt-in';

export type RecoveryDeliveryMethod =
  'email-only' | 'sms-only' | 'email-then-sms' | 'sms-then-email';

export type AccountRecoverySettings =
  { enabled: false } | { enabled: true; deliveryMethod: RecoveryDeliveryMethod };

export type AcrLevel = '1' | '2' | '3' | '4';
/** The changed levels; null puts one back to its default value. */
export type AcrLevelChanges = Partial<Record<AcrLevel, string | null>>;

export type VerifiableAttribute = 'email' | 'phone_number';

export interface AttributeVerificationSettings {
  attributesToVerify: VerifiableAttribute[];
  attributesRequireVerificationBeforeUpdate: VerifiableAttribute[];
}

/** loaded: both lists that the form was opened with. */
export type AttributeVerificationChange = Partial<AttributeVerificationSettings> & {
  loaded: Record<keyof AttributeVerificationSettings, string[]>;
};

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
  emailSubject: string;
  emailMessage: string;
  emailSubjectByLink: string;
  emailMessageByLink: string;
  smsMessage: string;
}

export interface InvitationMessageSettings {
  emailSubject: string;
  emailMessage: string;
  smsMessage: string;
}
