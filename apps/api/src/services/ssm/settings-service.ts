import {
  GetServiceSettingCommand,
  type ParameterTier,
  type SSMClient,
  UpdateServiceSettingCommand,
} from '@aws-sdk/client-ssm';

const DEFAULT_TIER_SETTING = '/ssm/parameter-store/default-parameter-tier';
const HIGH_THROUGHPUT_SETTING = '/ssm/parameter-store/high-throughput-enabled';
const ENABLED = 'true';

export interface ParameterStoreSettings {
  /** Standard, Advanced or Intelligent-Tiering. */
  defaultTier: string;
  highThroughput: boolean;
}

export interface UpdateSettingsInput {
  defaultTier?: ParameterTier | undefined;
  highThroughput?: boolean | undefined;
}

export function createSettingsService({ getClient }: { getClient: () => SSMClient }) {
  async function read(settingId: string): Promise<string> {
    const { ServiceSetting } = await getClient().send(
      new GetServiceSettingCommand({ SettingId: settingId }),
    );
    return ServiceSetting?.SettingValue ?? '';
  }

  function write(settingId: string, value: string) {
    return getClient().send(
      new UpdateServiceSettingCommand({ SettingId: settingId, SettingValue: value }),
    );
  }

  return {
    async getSettings(): Promise<ParameterStoreSettings> {
      const [defaultTier, highThroughput] = await Promise.all([
        read(DEFAULT_TIER_SETTING),
        read(HIGH_THROUGHPUT_SETTING),
      ]);
      return { defaultTier, highThroughput: highThroughput === ENABLED };
    },

    /** Saves the given ones; each is a setting of its own in AWS. */
    async updateSettings({ defaultTier, highThroughput }: UpdateSettingsInput): Promise<void> {
      if (defaultTier !== undefined) await write(DEFAULT_TIER_SETTING, defaultTier);
      if (highThroughput !== undefined) {
        await write(HIGH_THROUGHPUT_SETTING, String(highThroughput));
      }
    },
  };
}

export type SettingsService = ReturnType<typeof createSettingsService>;
