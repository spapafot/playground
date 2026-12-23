/** Mirrors of the DTOs of /api/ec2/settings (apps/api/src/services/ec2/settings/settings-service.ts). */

export type EnabledState = 'enabled' | 'disabled';
export type HttpTokensState = 'optional' | 'required';
export type SnapshotBlockState = 'unblocked' | 'block-new-sharing' | 'block-all-sharing';
export type CpuCredits = 'standard' | 'unlimited';

/** The account's IMDS defaults; null is "No preference". */
export interface InstanceMetadataDefaults {
  httpEndpoint: EnabledState | null;
  httpTokens: HttpTokensState | null;
  httpTokensEnforced: EnabledState | null;
  httpPutResponseHopLimit: number | null;
  instanceMetadataTags: EnabledState | null;
}

export interface DataProtectionSettings {
  ebsEncryptionByDefault: boolean;
  imageBlockPublicAccessState: string | null;
  snapshotBlockPublicAccessState: string | null;
  instanceMetadataDefaults: InstanceMetadataDefaults;
}

export type AllowedImagesState = 'disabled' | 'audit-mode' | 'enabled';
export type ResourceVisibility = 'hidden' | 'visible';

export interface AllowedImagesSettings {
  state: AllowedImagesState;
  /** The API's own JSON, for example { "ImageProviders": ["amazon"] }. */
  imageCriteria: Record<string, unknown>[];
}

/** The new settings and the ones the dialog opened with; the API refuses the save if they changed. */
export interface AllowedImagesEdit extends AllowedImagesSettings {
  loaded: AllowedImagesSettings;
}

export interface ZoneSummary {
  zoneName: string;
  zoneId: string | null;
  zoneType: string | null;
  groupName: string | null;
  networkBorderGroup: string | null;
  optInStatus: string | null;
  state: string | null;
}

export interface CreditSpecificationSummary {
  instanceFamily: string;
  cpuCredits: string | null;
}
