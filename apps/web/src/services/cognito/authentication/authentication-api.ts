import { request } from '../../../api/client';
import { userPoolApiPath } from '../cognito-queries';
import type {
  AccountRecoverySettings,
  AcrLevelValues,
  AttributeVerificationSettings,
  CustomAttributeInput,
  DeviceTrackingSettings,
  EmailSettings,
  FirstAuthFactor,
  InvitationMessageSettings,
  MfaConfigDetail,
  MfaSettings,
  PasskeySettings,
  PasswordPolicySettings,
  SmsSettings,
  VerificationMessageSettings,
} from './authentication-types';

function put(poolId: string, part: string, body: unknown): Promise<void> {
  return request<void>(`${userPoolApiPath(poolId)}/${part}`, { method: 'PUT', body });
}

/** The IAM module's role list, reduced to what the SMS role picker shows. */
export interface IamRoleOption {
  roleName: string;
  arn: string;
}

export const authenticationApi = {
  listIamRoles: async (): Promise<IamRoleOption[]> =>
    (await request<{ roles: IamRoleOption[] }>('/iam/roles')).roles.map(({ roleName, arn }) => ({
      roleName,
      arn,
    })),
  getMfaConfig: async (poolId: string): Promise<MfaConfigDetail> =>
    (await request<{ mfaConfig: MfaConfigDetail }>(`${userPoolApiPath(poolId)}/mfa-config`))
      .mfaConfig,
  setEmail: (poolId: string, settings: EmailSettings) =>
    put(poolId, 'email-configuration', settings),
  setSms: (poolId: string, settings: SmsSettings) => put(poolId, 'sms-configuration', settings),
  setPasswordPolicy: (poolId: string, settings: PasswordPolicySettings) =>
    put(poolId, 'password-policy', settings),
  setPasskey: (poolId: string, settings: PasskeySettings) => put(poolId, 'passkey', settings),
  setSignInFactors: (poolId: string, allowedFirstAuthFactors: FirstAuthFactor[]) =>
    put(poolId, 'sign-in-factors', { allowedFirstAuthFactors }),
  setMfa: (poolId: string, settings: MfaSettings) => put(poolId, 'mfa', settings),
  setDeviceTracking: (poolId: string, settings: DeviceTrackingSettings) =>
    put(poolId, 'device-tracking', settings),
  setAccountRecovery: (poolId: string, settings: AccountRecoverySettings) =>
    put(poolId, 'account-recovery', settings),
  setAcr: (poolId: string, levels: AcrLevelValues) => put(poolId, 'acr-configuration', { levels }),
  setAttributeVerification: (poolId: string, settings: AttributeVerificationSettings) =>
    put(poolId, 'attribute-verification', settings),
  addCustomAttributes: (poolId: string, attributes: CustomAttributeInput[]) =>
    request<void>(`${userPoolApiPath(poolId)}/custom-attributes`, {
      method: 'POST',
      body: { attributes },
    }),
  setSelfRegistration: (poolId: string, enabled: boolean) =>
    put(poolId, 'self-registration', { enabled }),
  setVerificationMessage: (poolId: string, settings: VerificationMessageSettings) =>
    put(poolId, 'message-templates/verification', settings),
  setInvitationMessage: (poolId: string, settings: InvitationMessageSettings) =>
    put(poolId, 'message-templates/invitation', settings),
  setMfaMessage: (poolId: string, smsMessage: string) =>
    put(poolId, 'message-templates/mfa', { smsMessage }),
};
