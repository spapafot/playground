import { request } from '../../../api/client';

export interface PasswordPolicy {
  minimumPasswordLength: number;
  requireUppercaseCharacters: boolean;
  requireLowercaseCharacters: boolean;
  requireNumbers: boolean;
  requireSymbols: boolean;
  /** Days until a password expires; null when passwords never expire. */
  maxPasswordAge: number | null;
  hardExpiry: boolean;
  allowUsersToChangePassword: boolean;
  /** Earlier passwords a user cannot reuse; null when reuse is allowed. */
  passwordReusePrevention: number | null;
}

export interface PasswordPolicyEdit extends PasswordPolicy {
  /** The policy that the page was opened with; null for the IAM default. */
  loaded: PasswordPolicy | null;
}

/** v1Token: valid only in the Regions enabled by default. v2Token: valid in every Region. */
export type GlobalEndpointTokenVersion = 'v1Token' | 'v2Token';

export interface StsSettings {
  globalEndpointTokenVersion: GlobalEndpointTokenVersion;
}

export const accountSettingsApi = {
  getAccountAlias: async (): Promise<string | null> =>
    (await request<{ alias: string | null }>('/iam/account-alias')).alias,
  setAccountAlias: (alias: string): Promise<void> =>
    request<void>('/iam/account-alias', { method: 'PUT', body: { alias } }),
  deleteAccountAlias: (): Promise<void> =>
    request<void>('/iam/account-alias', { method: 'DELETE' }),
  /** Null while the account uses the IAM default password policy. */
  getPasswordPolicy: async (): Promise<PasswordPolicy | null> =>
    (await request<{ passwordPolicy: PasswordPolicy | null }>('/iam/password-policy'))
      .passwordPolicy,
  updatePasswordPolicy: (edit: PasswordPolicyEdit): Promise<void> =>
    request<void>('/iam/password-policy', { method: 'PUT', body: edit }),
  deletePasswordPolicy: (): Promise<void> =>
    request<void>('/iam/password-policy', { method: 'DELETE' }),
  getStsSettings: async (): Promise<StsSettings> =>
    (await request<{ stsSettings: StsSettings }>('/iam/sts-settings')).stsSettings,
  setStsSettings: (settings: StsSettings): Promise<void> =>
    request<void>('/iam/sts-settings', { method: 'PUT', body: settings }),
};
