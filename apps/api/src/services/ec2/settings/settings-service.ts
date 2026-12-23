import {
  DescribeAvailabilityZonesCommand,
  DisableAllowedImagesSettingsCommand,
  DisableEbsEncryptionByDefaultCommand,
  DisableImageBlockPublicAccessCommand,
  DisableSerialConsoleAccessCommand,
  DisableSnapshotBlockPublicAccessCommand,
  type EC2Client,
  EnableAllowedImagesSettingsCommand,
  EnableEbsEncryptionByDefaultCommand,
  EnableImageBlockPublicAccessCommand,
  EnableSerialConsoleAccessCommand,
  EnableSnapshotBlockPublicAccessCommand,
  GetAllowedImagesSettingsCommand,
  GetDefaultCreditSpecificationCommand,
  GetEbsEncryptionByDefaultCommand,
  GetImageBlockPublicAccessStateCommand,
  GetInstanceMetadataDefaultsCommand,
  GetManagedResourceVisibilityCommand,
  GetSerialConsoleAccessStatusCommand,
  GetSnapshotBlockPublicAccessStateCommand,
  ModifyDefaultCreditSpecificationCommand,
  ModifyInstanceMetadataDefaultsCommand,
  ModifyManagedResourceVisibilityCommand,
  ReplaceImageCriteriaInAllowedImagesSettingsCommand,
  type AvailabilityZone,
  type ImageCriterion,
  type ImageCriterionRequest,
} from '@aws-sdk/client-ec2';

export const SNAPSHOT_BLOCK_STATES = [
  'unblocked',
  'block-new-sharing',
  'block-all-sharing',
] as const;
export type SnapshotBlockState = (typeof SNAPSHOT_BLOCK_STATES)[number];

/** The burstable families the console's Default credit specification tab lists. */
export const BURSTABLE_FAMILIES = ['t2', 't3', 't3a', 't4g'] as const;
export type BurstableFamily = (typeof BURSTABLE_FAMILIES)[number];
export const CPU_CREDIT_OPTIONS = ['standard', 'unlimited'] as const;
export type CpuCredits = (typeof CPU_CREDIT_OPTIONS)[number];

export const ENABLED_STATES = ['enabled', 'disabled'] as const;
export type EnabledState = (typeof ENABLED_STATES)[number];
export const HTTP_TOKENS_STATES = ['optional', 'required'] as const;
export type HttpTokensState = (typeof HTTP_TOKENS_STATES)[number];

export const ALLOWED_IMAGES_STATES = ['disabled', 'audit-mode', 'enabled'] as const;
export type AllowedImagesState = (typeof ALLOWED_IMAGES_STATES)[number];
export const RESOURCE_VISIBILITIES = ['hidden', 'visible'] as const;
export type ResourceVisibility = (typeof RESOURCE_VISIBILITIES)[number];

/** The criteria keep the API's own JSON, because the console edits them as JSON. */
export interface AllowedImagesSettings {
  state: AllowedImagesState;
  imageCriteria: ImageCriterion[];
}

// ModifyInstanceMetadataDefaults clears a value with these instead of leaving it out
const NO_PREFERENCE = 'no-preference';
const NO_HOP_LIMIT_PREFERENCE = -1;

/** The account's IMDS defaults; null is "No preference". */
export interface InstanceMetadataDefaults {
  httpEndpoint: EnabledState | null;
  /** optional (V1 and V2) or required (V2 only). */
  httpTokens: HttpTokensState | null;
  /** Whether launches that allow IMDSv1 are refused. */
  httpTokensEnforced: EnabledState | null;
  httpPutResponseHopLimit: number | null;
  instanceMetadataTags: EnabledState | null;
}

export interface DataProtectionSettings {
  ebsEncryptionByDefault: boolean;
  /** unblocked or block-new-sharing. */
  imageBlockPublicAccessState: string | null;
  /** unblocked, block-new-sharing or block-all-sharing. */
  snapshotBlockPublicAccessState: string | null;
  instanceMetadataDefaults: InstanceMetadataDefaults;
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

export function toZoneSummary(zone: AvailabilityZone): ZoneSummary {
  return {
    zoneName: zone.ZoneName ?? '',
    zoneId: zone.ZoneId ?? null,
    zoneType: zone.ZoneType ?? null,
    groupName: zone.GroupName ?? null,
    networkBorderGroup: zone.NetworkBorderGroup ?? null,
    optInStatus: zone.OptInStatus ?? null,
    state: zone.State ?? null,
  };
}

/** The API value, or null for "No preference" (left out, or the literal no-preference). */
function preference<Value extends string>(
  value: string | undefined,
  allowed: readonly Value[],
): Value | null {
  return allowed.find((candidate) => candidate === value) ?? null;
}

export function createSettingsService(getClient: () => EC2Client) {
  async function getDataProtection(): Promise<DataProtectionSettings> {
    const client = getClient();
    const [ebs, images, snapshots, metadata] = await Promise.all([
      client.send(new GetEbsEncryptionByDefaultCommand({})),
      client.send(new GetImageBlockPublicAccessStateCommand({})),
      client.send(new GetSnapshotBlockPublicAccessStateCommand({})),
      client.send(new GetInstanceMetadataDefaultsCommand({})),
    ]);
    const defaults = metadata.AccountLevel ?? {};
    return {
      ebsEncryptionByDefault: ebs.EbsEncryptionByDefault ?? false,
      imageBlockPublicAccessState: images.ImageBlockPublicAccessState ?? null,
      snapshotBlockPublicAccessState: snapshots.State ?? null,
      instanceMetadataDefaults: {
        httpEndpoint: preference(defaults.HttpEndpoint, ENABLED_STATES),
        httpTokens: preference(defaults.HttpTokens, HTTP_TOKENS_STATES),
        httpTokensEnforced: preference(defaults.HttpTokensEnforced, ENABLED_STATES),
        httpPutResponseHopLimit: defaults.HttpPutResponseHopLimit ?? null,
        instanceMetadataTags: preference(defaults.InstanceMetadataTags, ENABLED_STATES),
      },
    };
  }

  async function setEbsEncryptionByDefault(enabled: boolean): Promise<void> {
    await getClient().send(
      enabled
        ? new EnableEbsEncryptionByDefaultCommand({})
        : new DisableEbsEncryptionByDefaultCommand({}),
    );
  }

  async function setImageBlockPublicAccess(blocked: boolean): Promise<void> {
    if (!blocked) {
      await getClient().send(new DisableImageBlockPublicAccessCommand({}));
      return;
    }
    await getClient().send(
      new EnableImageBlockPublicAccessCommand({ ImageBlockPublicAccessState: 'block-new-sharing' }),
    );
  }

  async function setSnapshotBlockPublicAccess(state: SnapshotBlockState): Promise<void> {
    if (state === 'unblocked') {
      await getClient().send(new DisableSnapshotBlockPublicAccessCommand({}));
      return;
    }
    await getClient().send(new EnableSnapshotBlockPublicAccessCommand({ State: state }));
  }

  async function setInstanceMetadataDefaults(defaults: InstanceMetadataDefaults): Promise<void> {
    await getClient().send(
      new ModifyInstanceMetadataDefaultsCommand({
        HttpEndpoint: defaults.httpEndpoint ?? NO_PREFERENCE,
        HttpTokens: defaults.httpTokens ?? NO_PREFERENCE,
        HttpTokensEnforced: defaults.httpTokensEnforced ?? NO_PREFERENCE,
        HttpPutResponseHopLimit: defaults.httpPutResponseHopLimit ?? NO_HOP_LIMIT_PREFERENCE,
        InstanceMetadataTags: defaults.instanceMetadataTags ?? NO_PREFERENCE,
      }),
    );
  }

  async function getSerialConsoleAccess(): Promise<boolean> {
    const response = await getClient().send(new GetSerialConsoleAccessStatusCommand({}));
    return response.SerialConsoleAccessEnabled ?? false;
  }

  async function setSerialConsoleAccess(enabled: boolean): Promise<void> {
    await getClient().send(
      enabled
        ? new EnableSerialConsoleAccessCommand({})
        : new DisableSerialConsoleAccessCommand({}),
    );
  }

  async function listZones(): Promise<ZoneSummary[]> {
    const response = await getClient().send(
      new DescribeAvailabilityZonesCommand({ AllAvailabilityZones: true }),
    );
    return (response.AvailabilityZones ?? []).map(toZoneSummary);
  }

  async function listCreditSpecifications(): Promise<CreditSpecificationSummary[]> {
    const client = getClient();
    return Promise.all(
      BURSTABLE_FAMILIES.map(async (instanceFamily) => {
        const response = await client.send(
          new GetDefaultCreditSpecificationCommand({ InstanceFamily: instanceFamily }),
        );
        return {
          instanceFamily,
          cpuCredits: response.InstanceFamilyCreditSpecification?.CpuCredits ?? null,
        };
      }),
    );
  }

  async function setCreditSpecification(
    instanceFamily: BurstableFamily,
    cpuCredits: CpuCredits,
  ): Promise<void> {
    await getClient().send(
      new ModifyDefaultCreditSpecificationCommand({
        InstanceFamily: instanceFamily,
        CpuCredits: cpuCredits,
      }),
    );
  }

  async function getAllowedImages(): Promise<AllowedImagesSettings> {
    const response = await getClient().send(new GetAllowedImagesSettingsCommand({}));
    return {
      state: preference(response.State, ALLOWED_IMAGES_STATES) ?? 'disabled',
      imageCriteria: response.ImageCriteria ?? [],
    };
  }

  /** The criteria go first: when EC2 refuses them, the state is still what it was. */
  async function setAllowedImages(
    state: AllowedImagesState,
    imageCriteria: ImageCriterionRequest[],
  ): Promise<void> {
    const client = getClient();
    await client.send(
      new ReplaceImageCriteriaInAllowedImagesSettingsCommand({ ImageCriteria: imageCriteria }),
    );
    if (state === 'disabled') {
      await client.send(new DisableAllowedImagesSettingsCommand({}));
      return;
    }
    await client.send(
      new EnableAllowedImagesSettingsCommand({ AllowedImagesSettingsState: state }),
    );
  }

  async function getManagedResourceVisibility(): Promise<ResourceVisibility> {
    const response = await getClient().send(new GetManagedResourceVisibilityCommand({}));
    return preference(response.Visibility?.DefaultVisibility, RESOURCE_VISIBILITIES) ?? 'visible';
  }

  async function setManagedResourceVisibility(visibility: ResourceVisibility): Promise<void> {
    await getClient().send(
      new ModifyManagedResourceVisibilityCommand({ DefaultVisibility: visibility }),
    );
  }

  return {
    getAllowedImages,
    setAllowedImages,
    getManagedResourceVisibility,
    setManagedResourceVisibility,
    getDataProtection,
    setEbsEncryptionByDefault,
    setImageBlockPublicAccess,
    setSnapshotBlockPublicAccess,
    setInstanceMetadataDefaults,
    getSerialConsoleAccess,
    setSerialConsoleAccess,
    listZones,
    listCreditSpecifications,
    setCreditSpecification,
  };
}

export type SettingsService = ReturnType<typeof createSettingsService>;
