import {
  type AcrLevelConfigType,
  type CognitoIdentityProviderClient,
  GetUserPoolMfaConfigCommand,
  type RecoveryOptionNameType,
  type RecoveryOptionType,
} from '@aws-sdk/client-cognito-identity-provider';
import { updateMfaConfig, updateUserPool } from '../user-pool-update.js';

/** Choice-based sign-in factors. SOFTWARE_TOKEN is an MFA factor only, so it is not offered. */
export const FIRST_AUTH_FACTORS = ['PASSWORD', 'EMAIL_OTP', 'SMS_OTP', 'WEB_AUTHN'] as const;
export type FirstAuthFactor = (typeof FIRST_AUTH_FACTORS)[number];

export const MFA_ENFORCEMENTS = ['OFF', 'OPTIONAL', 'ON'] as const;
export type MfaEnforcement = (typeof MFA_ENFORCEMENTS)[number];

/** SMS MFA is not a choice: the emulator offers it whenever the pool has an SMS configuration. */
export interface MfaSettings {
  enforcement: MfaEnforcement;
  authenticatorApps: boolean;
  email: boolean;
}

export const DEVICE_TRACKING_MODES = ['off', 'always', 'opt-in'] as const;
export type DeviceTrackingMode = (typeof DEVICE_TRACKING_MODES)[number];

export interface DeviceTrackingSettings {
  mode: DeviceTrackingMode;
  /** Not on the console's form; the pool's current value is sent back. */
  challengeRequiredOnNewDevice: boolean;
}

export const RECOVERY_DELIVERY_METHODS = [
  'email-only',
  'sms-only',
  'email-then-sms',
  'sms-then-email',
] as const;
export type RecoveryDeliveryMethod = (typeof RECOVERY_DELIVERY_METHODS)[number];

export type AccountRecoverySettings =
  { enabled: false } | { enabled: true; deliveryMethod: RecoveryDeliveryMethod };

export const ACR_LEVELS = ['1', '2', '3', '4'] as const;
export type AcrLevel = (typeof ACR_LEVELS)[number];
/** A level without a value keeps the default, urn:cognito:loa:<level>. */
export type AcrLevelValues = Partial<Record<AcrLevel, string>>;

const MECHANISMS_BY_METHOD: Record<RecoveryDeliveryMethod, RecoveryOptionNameType[]> = {
  'email-only': ['verified_email'],
  'sms-only': ['verified_phone_number'],
  'email-then-sms': ['verified_email', 'verified_phone_number'],
  'sms-then-email': ['verified_phone_number', 'verified_email'],
};

export async function setSignInFactors(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  factors: FirstAuthFactor[],
): Promise<void> {
  await updateUserPool(client, userPoolId, {
    Policies: { SignInPolicy: { AllowedFirstAuthFactors: factors } },
  });
}

export async function setMfa(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: MfaSettings,
): Promise<void> {
  // Turning MFA off keeps the methods, so turning it on again starts from them
  if (settings.enforcement === 'OFF') {
    await updateMfaConfig(client, userPoolId, { MfaConfiguration: 'OFF' });
    return;
  }
  const current = await client.send(new GetUserPoolMfaConfigCommand({ UserPoolId: userPoolId }));
  await updateMfaConfig(client, userPoolId, {
    MfaConfiguration: settings.enforcement,
    SoftwareTokenMfaConfiguration: { Enabled: settings.authenticatorApps },
    // An empty configuration turns email MFA on with Cognito's default message
    EmailMfaConfiguration: settings.email ? (current.EmailMfaConfiguration ?? {}) : undefined,
  });
}

export async function setDeviceTracking(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: DeviceTrackingSettings,
): Promise<void> {
  await updateUserPool(client, userPoolId, {
    DeviceConfiguration:
      settings.mode === 'off'
        ? undefined
        : {
            ChallengeRequiredOnNewDevice: settings.challengeRequiredOnNewDevice,
            DeviceOnlyRememberedOnUserPrompt: settings.mode === 'opt-in',
          },
  });
}

export function toRecoveryMechanisms(settings: AccountRecoverySettings): RecoveryOptionType[] {
  // The emulator refuses admin_only next to any other mechanism
  const names: RecoveryOptionNameType[] = settings.enabled
    ? MECHANISMS_BY_METHOD[settings.deliveryMethod]
    : ['admin_only'];
  return names.map((name, index) => ({ Name: name, Priority: index + 1 }));
}

export async function setAccountRecovery(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: AccountRecoverySettings,
): Promise<void> {
  await updateUserPool(client, userPoolId, {
    AccountRecoverySetting: { RecoveryMechanisms: toRecoveryMechanisms(settings) },
  });
}

export function toAcrConfiguration(
  values: AcrLevelValues,
): Record<string, AcrLevelConfigType> | undefined {
  const configuration: Record<string, AcrLevelConfigType> = {};
  for (const level of ACR_LEVELS) {
    const value = values[level];
    // AWS keys the map Level1 to Level4; emulator releases up to 1.0.553 accepted any key
    if (value) configuration[`Level${level}`] = { AcrValue: value };
  }
  // Leaving AcrConfiguration out puts every level back to its default
  return Object.keys(configuration).length > 0 ? configuration : undefined;
}

export async function setAcrConfiguration(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  values: AcrLevelValues,
): Promise<void> {
  await updateUserPool(client, userPoolId, { AcrConfiguration: toAcrConfiguration(values) });
}
