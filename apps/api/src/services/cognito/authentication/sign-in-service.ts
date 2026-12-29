import {
  type AcrLevelConfigType,
  type AuthFactorType,
  type CognitoIdentityProviderClient,
  GetUserPoolSessionConfigurationCommand,
  type GetUserPoolMfaConfigResponse,
  type RecoveryOptionNameType,
  type RecoveryOptionType,
  SetUserPoolSessionConfigurationCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { applyListEdit, assertLoadedState } from '../../shared/loaded-state.js';
import { given } from '../given.js';
import { updateMfaConfig, updateUserPool } from '../user-pool-update.js';

/** Choice-based sign-in factors. SOFTWARE_TOKEN is an MFA factor only, so it is not offered. */
export const FIRST_AUTH_FACTORS = ['PASSWORD', 'EMAIL_OTP', 'SMS_OTP', 'WEB_AUTHN'] as const;
export type FirstAuthFactor = (typeof FIRST_AUTH_FACTORS)[number];

export const MFA_ENFORCEMENTS = ['OFF', 'OPTIONAL', 'ON'] as const;
export type MfaEnforcement = (typeof MFA_ENFORCEMENTS)[number];

/**
 * A setting that is left out stays as it is. SMS MFA is not a choice: the emulator offers it
 * whenever the pool has an SMS configuration.
 */
export interface MfaSettings {
  enforcement?: MfaEnforcement;
  authenticatorApps?: boolean;
  email?: boolean;
}

export const DEVICE_TRACKING_MODES = ['off', 'always', 'opt-in'] as const;
export type DeviceTrackingMode = (typeof DEVICE_TRACKING_MODES)[number];

export interface DeviceTrackingSettings {
  mode: DeviceTrackingMode;
  /** Not on the console's form; the pool's current value stays when it is left out. */
  challengeRequiredOnNewDevice?: boolean;
}

/** The highest limit of token sessions that Cognito takes. */
export const MAX_SESSIONS_PER_USER = 100;
const DEFAULT_SESSIONS_PER_USER = 20;

export interface SessionTracking {
  isEnabled: boolean;
  /** Token sessions only. A sign-in above the limit ends the least recently used one. */
  maxSessionsPerUser: number;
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
/** Null puts a level back to the default, urn:cognito:loa:<level>. A level left out stays. */
export type AcrLevelValues = Partial<Record<AcrLevel, string | null>>;

const MECHANISMS_BY_METHOD: Record<RecoveryDeliveryMethod, RecoveryOptionNameType[]> = {
  'email-only': ['verified_email'],
  'sms-only': ['verified_phone_number'],
  'email-then-sms': ['verified_email', 'verified_phone_number'],
  'sms-then-email': ['verified_phone_number', 'verified_email'],
};

/** `loaded` are the factors that the form was opened with; without them, `factors` replace all. */
export async function setSignInFactors(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  factors: FirstAuthFactor[],
  loaded?: string[],
): Promise<void> {
  await updateUserPool(client, userPoolId, ({ Policies }) => {
    const current = Policies?.SignInPolicy?.AllowedFirstAuthFactors ?? [];
    return {
      Policies: {
        SignInPolicy: {
          AllowedFirstAuthFactors: applyListEdit(
            current,
            loaded ?? current,
            factors,
          ) as AuthFactorType[],
        },
      },
    };
  });
}

function toMfaSettings(current: GetUserPoolMfaConfigResponse): Required<MfaSettings> {
  return {
    enforcement: current.MfaConfiguration ?? 'OFF',
    authenticatorApps: current.SoftwareTokenMfaConfiguration?.Enabled === true,
    email: current.EmailMfaConfiguration !== undefined,
  };
}

/** `loaded` are the settings that the form was opened with: MFA needs at least one method. */
export async function setMfa(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: MfaSettings,
  loaded?: MfaSettings,
): Promise<void> {
  const { enforcement, authenticatorApps, email } = settings;
  await updateMfaConfig(client, userPoolId, (current) => {
    assertLoadedState('Multi-factor authentication', loaded, toMfaSettings(current));
    return {
      ...given({
        MfaConfiguration: enforcement,
        SoftwareTokenMfaConfiguration:
          authenticatorApps === undefined ? undefined : { Enabled: authenticatorApps },
      }),
      // An empty configuration turns email MFA on with Cognito's default message, none turns it off
      ...(email === undefined
        ? {}
        : { EmailMfaConfiguration: email ? (current.EmailMfaConfiguration ?? {}) : undefined }),
    };
  });
}

export async function setDeviceTracking(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  settings: DeviceTrackingSettings,
): Promise<void> {
  await updateUserPool(client, userPoolId, ({ DeviceConfiguration }) => ({
    DeviceConfiguration:
      settings.mode === 'off'
        ? undefined
        : {
            ChallengeRequiredOnNewDevice:
              settings.challengeRequiredOnNewDevice ??
              DeviceConfiguration?.ChallengeRequiredOnNewDevice ??
              false,
            DeviceOnlyRememberedOnUserPrompt: settings.mode === 'opt-in',
          },
  }));
}

export async function getSessionTracking(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<SessionTracking> {
  const { UserSessionTracking, TokenSession } = await client.send(
    new GetUserPoolSessionConfigurationCommand({ UserPoolId: userPoolId }),
  );
  return {
    isEnabled: UserSessionTracking === 'ENABLED',
    maxSessionsPerUser: TokenSession?.MaxPerUser ?? DEFAULT_SESSIONS_PER_USER,
  };
}

/** Cognito wants both settings in every request, so one that is left out is sent as it is now. */
export async function setSessionTracking(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  changes: Partial<SessionTracking>,
): Promise<void> {
  const current = await getSessionTracking(client, userPoolId);
  const isEnabled = changes.isEnabled ?? current.isEnabled;
  await client.send(
    new SetUserPoolSessionConfigurationCommand({
      UserPoolId: userPoolId,
      UserSessionTracking: isEnabled ? 'ENABLED' : 'DISABLED',
      TokenSession: { MaxPerUser: changes.maxSessionsPerUser ?? current.maxSessionsPerUser },
    }),
  );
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
  current: Readonly<Record<string, AcrLevelConfigType>> = {},
): Record<string, AcrLevelConfigType> | undefined {
  const configuration: Record<string, AcrLevelConfigType> = { ...current };
  for (const level of ACR_LEVELS) {
    const value = values[level];
    // AWS keys the map Level1 to Level4; emulator releases up to 1.0.553 accepted any key
    if (value) configuration[`Level${level}`] = { AcrValue: value };
    else if (value === null) delete configuration[`Level${level}`];
  }
  // Leaving AcrConfiguration out puts every level back to its default
  return Object.keys(configuration).length > 0 ? configuration : undefined;
}

export async function setAcrConfiguration(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  values: AcrLevelValues,
): Promise<void> {
  await updateUserPool(client, userPoolId, ({ AcrConfiguration }) => ({
    AcrConfiguration: toAcrConfiguration(values, AcrConfiguration),
  }));
}
