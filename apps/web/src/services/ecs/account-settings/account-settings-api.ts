import { request } from '../../../api/client';

export interface AccountSetting {
  name: string;
  value: string;
  /** The account root for a default value, the caller for one it set itself. */
  principalArn: string | null;
  type: string | null;
}

export interface AccountSettingsView {
  /** The identity the emulator's credentials belong to; null when it could not be read. */
  principalArn: string | null;
  settings: AccountSetting[];
}

export interface AccountSettingChange {
  name: string;
  value: string;
}

export const accountSettingsApi = {
  get: async (): Promise<AccountSettingsView> =>
    (await request<{ accountSettings: AccountSettingsView }>('/ecs/account-settings'))
      .accountSettings,

  update: (settings: AccountSettingChange[]): Promise<void> =>
    request<void>('/ecs/account-settings', { method: 'PUT', body: { settings } }),
};
