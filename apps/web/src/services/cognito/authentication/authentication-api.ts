import { request } from '../../../api/client';
import { userPoolApiPath } from '../cognito-queries';
import type {
  AccountRecoverySettings,
  AcrLevelChanges,
  AttributeVerificationChange,
  CustomAttributeInput,
  DeviceTrackingMode,
  EmailChange,
  InvitationMessageSettings,
  MfaConfigDetail,
  MfaChange,
  PasskeySettings,
  PasswordPolicySettings,
  SessionTracking,
  SignInFactorsChange,
  SmsChange,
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

/** Each setter takes only what the user changed; the API keeps every other setting. */
export const authenticationApi = {
  listIamRoles: async (): Promise<IamRoleOption[]> =>
    (await request<{ roles: IamRoleOption[] }>('/iam/roles')).roles.map(({ roleName, arn }) => ({
      roleName,
      arn,
    })),
  getMfaConfig: async (poolId: string): Promise<MfaConfigDetail> =>
    (await request<{ mfaConfig: MfaConfigDetail }>(`${userPoolApiPath(poolId)}/mfa-config`))
      .mfaConfig,
  setEmail: (poolId: string, changes: EmailChange) => put(poolId, 'email-configuration', changes),
  setSms: (poolId: string, change: SmsChange) => put(poolId, 'sms-configuration', change),
  setPasswordPolicy: (poolId: string, changes: Partial<PasswordPolicySettings>) =>
    put(poolId, 'password-policy', changes),
  setPasskey: (poolId: string, changes: Partial<PasskeySettings>) =>
    put(poolId, 'passkey', changes),
  setSignInFactors: (poolId: string, change: SignInFactorsChange) =>
    put(poolId, 'sign-in-factors', change),
  setMfa: (poolId: string, changes: MfaChange) => put(poolId, 'mfa', changes),
  setDeviceTracking: (poolId: string, mode: DeviceTrackingMode) =>
    put(poolId, 'device-tracking', { mode }),
  getSessionTracking: async (poolId: string): Promise<SessionTracking> =>
    (
      await request<{ sessionTracking: SessionTracking }>(
        `${userPoolApiPath(poolId)}/session-tracking`,
      )
    ).sessionTracking,
  setSessionTracking: (poolId: string, changes: Partial<SessionTracking>) =>
    put(poolId, 'session-tracking', changes),
  setAccountRecovery: (poolId: string, settings: AccountRecoverySettings) =>
    put(poolId, 'account-recovery', settings),
  setAcr: (poolId: string, levels: AcrLevelChanges) => put(poolId, 'acr-configuration', { levels }),
  /** loaded: the lists that the form was opened with. */
  setAttributeVerification: (poolId: string, changes: AttributeVerificationChange) =>
    put(poolId, 'attribute-verification', changes),
  addCustomAttributes: (poolId: string, attributes: CustomAttributeInput[]) =>
    request<void>(`${userPoolApiPath(poolId)}/custom-attributes`, {
      method: 'POST',
      body: { attributes },
    }),
  setSelfRegistration: (poolId: string, enabled: boolean) =>
    put(poolId, 'self-registration', { enabled }),
  setVerificationMessage: (poolId: string, changes: Partial<VerificationMessageSettings>) =>
    put(poolId, 'message-templates/verification', changes),
  setInvitationMessage: (poolId: string, changes: Partial<InvitationMessageSettings>) =>
    put(poolId, 'message-templates/invitation', changes),
  setMfaMessage: (poolId: string, smsMessage: string) =>
    put(poolId, 'message-templates/mfa', { smsMessage }),
};
