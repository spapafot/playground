import { request } from '../../../api/client';
import type {
  AllowedImagesEdit,
  AllowedImagesSettings,
  CpuCredits,
  CreditSpecificationSummary,
  DataProtectionSettings,
  InstanceMetadataDefaults,
  ResourceVisibility,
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

  setInstanceMetadataDefaults: (defaults: Partial<InstanceMetadataDefaults>) =>
    put('/instance-metadata-defaults', defaults),

  getAllowedImages: async (): Promise<AllowedImagesSettings> =>
    (await request<{ allowedImages: AllowedImagesSettings }>(`${SETTINGS_API_PATH}/allowed-images`))
      .allowedImages,

  setAllowedImages: (edit: AllowedImagesEdit) => put('/allowed-images', edit),

  getManagedResourceVisibility: async (): Promise<ResourceVisibility> =>
    (
      await request<{ managedResourceVisibility: { defaultVisibility: ResourceVisibility } }>(
        `${SETTINGS_API_PATH}/managed-resource-visibility`,
      )
    ).managedResourceVisibility.defaultVisibility,

  setManagedResourceVisibility: (defaultVisibility: ResourceVisibility) =>
    put('/managed-resource-visibility', { defaultVisibility }),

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
