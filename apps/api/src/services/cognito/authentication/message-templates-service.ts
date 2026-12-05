import type { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { updateUserPool } from '../user-pool-update.js';

export const VERIFICATION_TYPES = ['CONFIRM_WITH_CODE', 'CONFIRM_WITH_LINK'] as const;
export type VerificationType = (typeof VERIFICATION_TYPES)[number];

/** Both email variants are sent, so switching the type keeps the other one's text. */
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

export async function setVerificationMessage(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: VerificationMessageSettings,
): Promise<void> {
  await updateUserPool(client, userPoolId, {
    VerificationMessageTemplate: {
      DefaultEmailOption: settings.defaultEmailOption,
      EmailSubject: settings.emailSubject ?? undefined,
      EmailMessage: settings.emailMessage ?? undefined,
      EmailSubjectByLink: settings.emailSubjectByLink ?? undefined,
      EmailMessageByLink: settings.emailMessageByLink ?? undefined,
      SmsMessage: settings.smsMessage,
    },
  });
}

export async function setInvitationMessage(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: InvitationMessageSettings,
): Promise<void> {
  await updateUserPool(client, userPoolId, {
    AdminCreateUserConfig: {
      InviteMessageTemplate: {
        EmailSubject: settings.emailSubject,
        EmailMessage: settings.emailMessage,
        SMSMessage: settings.smsMessage,
      },
    },
  });
}

/** The MFA message is the pool's SmsAuthenticationMessage (SMS MFA and SMS sign-in codes). */
export async function setMfaMessage(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  smsMessage: string,
): Promise<void> {
  await updateUserPool(client, userPoolId, { SmsAuthenticationMessage: smsMessage });
}
