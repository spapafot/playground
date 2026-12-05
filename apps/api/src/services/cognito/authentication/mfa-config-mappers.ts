import type { GetUserPoolMfaConfigCommandOutput } from '@aws-sdk/client-cognito-identity-provider';
import type { MfaConfiguration } from '../user-pool-mappers.js';

export type UserVerification = 'preferred' | 'required';

/** GetUserPoolMfaConfig, which the pool detail does not carry: MFA methods and passkeys. */
export interface MfaConfigDetail {
  mfaConfiguration: MfaConfiguration;
  authenticatorAppsEnabled: boolean;
  /**
   * The emulator reports SMS MFA whenever the pool has an SMS configuration, and offers it to
   * users then (probed), so this follows the SMS configuration.
   */
  smsEnabled: boolean;
  smsAuthenticationMessage: string | null;
  emailEnabled: boolean;
  emailMessage: string | null;
  emailSubject: string | null;
  /** Null until passkeys are configured. */
  webAuthn: {
    relyingPartyId: string | null;
    userVerification: UserVerification;
  } | null;
}

const DEFAULT_USER_VERIFICATION: UserVerification = 'preferred';

export function toMfaConfigDetail(output: GetUserPoolMfaConfigCommandOutput): MfaConfigDetail {
  const webAuthn = output.WebAuthnConfiguration;
  return {
    mfaConfiguration: (output.MfaConfiguration ?? 'OFF') as MfaConfiguration,
    authenticatorAppsEnabled: output.SoftwareTokenMfaConfiguration?.Enabled === true,
    smsEnabled: output.SmsMfaConfiguration !== undefined,
    smsAuthenticationMessage: output.SmsMfaConfiguration?.SmsAuthenticationMessage ?? null,
    emailEnabled: output.EmailMfaConfiguration !== undefined,
    emailMessage: output.EmailMfaConfiguration?.Message ?? null,
    emailSubject: output.EmailMfaConfiguration?.Subject ?? null,
    webAuthn: webAuthn
      ? {
          relyingPartyId: webAuthn.RelyingPartyId ?? null,
          userVerification: (webAuthn.UserVerification ??
            DEFAULT_USER_VERIFICATION) as UserVerification,
        }
      : null,
  };
}
