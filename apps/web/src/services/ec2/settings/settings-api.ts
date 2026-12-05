import { request } from '../../../api/client';
import type {
  CpuCredits,
  CreditSpecificationSummary,
  DataProtectionSettings,
  InstanceMetadataDefaults,
  SnapshotBlockState,
  ZoneSummary,
} from './settings-types';

const SETTINGS_API_PATH = '/ec2/settings';

function put(path: string, body: unknown): Promise<void> {
  return request<void>(`${SETTINGS_API_PATH}${path}`, { method: 'PUT', body });
}

export const settingsApi = {
  getDataProtection: async (): Promise<DataProtectionSettings> =>
    (
      await request<{ dataProtection: DataProtectionSettings }>(
        `${SETTINGS_API_PATH}/data-protection`,
      )
    ).dataProtection,

  setEbsEncryptionByDefault: (enabled: boolean) => put('/ebs-encryption', { enabled }),

  setImageBlockPublicAccess: (blocked: boolean) => put('/image-block-public-access', { blocked }),

  setSnapshotBlockPublicAccess: (state: SnapshotBlockState) =>
    put('/snapshot-block-public-access', { state }),

  setInstanceMetadataDefaults: (defaults: InstanceMetadataDefaults) =>
    put('/instance-metadata-defaults', defaults),

  getSerialConsoleAccess: async (): Promise<boolean> =>
    (
      await request<{ serialConsoleAccess: { enabled: boolean } }>(
        `${SETTINGS_API_PATH}/serial-console`,
      )
    ).serialConsoleAccess.enabled,

  setSerialConsoleAccess: (enabled: boolean) => put('/serial-console', { enabled }),

  listZones: async (): Promise<ZoneSummary[]> =>
    (await request<{ zones: ZoneSummary[] }>(`${SETTINGS_API_PATH}/zones`)).zones,

  listCreditSpecifications: async (): Promise<CreditSpecificationSummary[]> =>
    (
      await request<{ creditSpecifications: CreditSpecificationSummary[] }>(
        `${SETTINGS_API_PATH}/credit-specifications`,
      )
    ).creditSpecifications,

  setCreditSpecification: (instanceFamily: string, cpuCredits: CpuCredits) =>
    put(`/credit-specifications/${encodeURIComponent(instanceFamily)}`, { cpuCredits }),
};
