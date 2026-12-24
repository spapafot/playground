import type { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { given } from '../given.js';
import { updateUserPool } from '../user-pool-update.js';

export const VERIFICATION_TYPES = ['CONFIRM_WITH_CODE', 'CONFIRM_WITH_LINK'] as const;
export type VerificationType = (typeof VERIFICATION_TYPES)[number];

/** A text that is left out stays as it is, so switching the type keeps the other one's text. */
export interface VerificationMessageSettings {
  defaultEmailOption?: VerificationType;
  emailSubject?: string;
  emailMessage?: string;
  emailSubjectByLink?: string;
  emailMessageByLink?: string;
  smsMessage?: string;
}

/** A text that is left out stays as it is. */
export interface InvitationMessageSettings {
  emailSubject?: string;
  emailMessage?: string;
  smsMessage?: string;
}

export async function setVerificationMessage(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: VerificationMessageSettings,
): Promise<void> {
  await updateUserPool(client, userPoolId, ({ VerificationMessageTemplate }) => ({
    VerificationMessageTemplate: {
      ...VerificationMessageTemplate,
      ...given({
        DefaultEmailOption: settings.defaultEmailOption,
        EmailSubject: settings.emailSubject,
        EmailMessage: settings.emailMessage,
        EmailSubjectByLink: settings.emailSubjectByLink,
        EmailMessageByLink: settings.emailMessageByLink,
        SmsMessage: settings.smsMessage,
      }),
    },
  }));
}

export async function setInvitationMessage(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: InvitationMessageSettings,
): Promise<void> {
  await updateUserPool(client, userPoolId, ({ AdminCreateUserConfig }) => ({
    AdminCreateUserConfig: {
      InviteMessageTemplate: {
        ...AdminCreateUserConfig?.InviteMessageTemplate,
        ...given({
          EmailSubject: settings.emailSubject,
          EmailMessage: settings.emailMessage,
          SMSMessage: settings.smsMessage,
        }),
      },
    },
  }));
}

/** The MFA message is the pool's SmsAuthenticationMessage (SMS MFA and SMS sign-in codes). */
export async function setMfaMessage(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  smsMessage: string,
): Promise<void> {
  await updateUserPool(client, userPoolId, { SmsAuthenticationMessage: smsMessage });
}
