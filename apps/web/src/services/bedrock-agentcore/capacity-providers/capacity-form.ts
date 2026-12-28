import {
  type ServiceRoleChoice,
  serviceRoleError,
  type WithRole,
} from '../components/service-role';
import { validateVpc, type VpcErrors, type VpcValues, vpcValues } from '../components/vpc-values';
import { suggestName } from '../components/suggested-names';
import { durationOf } from '../components/durations';
import { type DurationValue, durationToSeconds } from '../../../utils/duration';
import type {
  CapacityProvider,
  CreateCapacityProviderInput,
  Monitoring,
  OperatingSystem,
  OtherLaunchSettings,
  ReservationPreference,
  VolumeSettings,
  VolumeSettingsInput,
  VolumeType,
} from './capacity-types';

const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const VOLUME_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const MAX_NAME_LENGTH = 48;
const COPY_SUFFIX = '_copy';
export const MAX_INSTANCE_TYPES = 30;
const MAX_VOLUME_GIB = 65_536;
const FREE_SPACE_RANGE: NumberRange = { minimum: 2, maximum: 65_000 };
const MIN_LIFECYCLE_SECONDS = 60;
export const MAX_LIFECYCLE_SECONDS = 1_209_600;
// What the console fills in for a new capacity provider
const DEFAULT_INSTANCE_TYPE = 'c6a.large';
const DEFAULT_IDLE_TIMEOUT_SECONDS = 900;
const DEFAULT_MAX_LIFETIME_SECONDS = 28_800;
const DEFAULT_VOLUME_GIB = '14';
/** The least that gp3 takes, and what it gets when nothing is set. */
const GP3_DEFAULTS = { iops: '3000', throughput: '125' };
/** The volume types that take IOPS. The emulator takes 100 to 256,000 for every type. */
const IOPS_RANGES: Partial<Record<VolumeType, NumberRange>> = {
  gp3: { minimum: 3000, maximum: 80_000 },
  io1: { minimum: 100, maximum: 64_000 },
  io2: { minimum: 100, maximum: 256_000 },
};
const THROUGHPUT_RANGE: NumberRange = { minimum: 125, maximum: 2000 };
const KEY_PAIR_NAME_PATTERN = /^[!-~]([ -~]{0,253}[!-~])?$/;
const INSTANCE_PROFILE_ARN_PATTERN =
  /^arn:aws(-[^:]+)?:iam::[0-9]{12}:instance-profile\/([!-~]{1,510}\/)?[\w+=,.@-]{1,128}$/;
const RESERVATION_ID_PATTERN = /^cr-[0-9a-z]+$/;
const RESOURCE_GROUP_ARN_PATTERN =
  /^arn:aws(-[^:]+)?:resource-groups:[a-z0-9-]+:[0-9]{12}:group\/[a-zA-Z0-9_-]+$/;
const KMS_KEY_ARN_PATTERN =
  /^arn:aws(-[^:]+)?:kms:[a-z0-9-]+:[0-9]{12}:key\/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const SNAPSHOT_ID_PATTERN = /^snap-[a-f0-9]{8,17}$/;
const DEFAULT_VOLUME_TYPE: VolumeType = 'gp3';

export const MAX_VOLUMES = 5;
export const MAX_DESCRIPTION_LENGTH = 4096;
export const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreCapacityProviderDefaultRole_';
const NAME_PREFIX = 'capacity_provider_';
const VOLUME_NAME_PREFIX = 'volume_';
export const NAME_CONSTRAINT =
  'Valid characters are letters, digits, and underscores. Must start with a letter. Maximum 48 characters.';
export const DESCRIPTION_CONSTRAINT = 'Maximum 4,096 characters.';
export const VOLUME_NAME_CONSTRAINT =
  'Valid characters are a-z, A-Z, 0-9, _ (underscore) and - (hyphen). The name can have up to 48 characters.';
export const SIZE_ERROR = 'Enter a whole number from 1 to 65,536.';
export const KMS_KEY_ERROR = 'Enter the ARN of a KMS key. An alias or a key ID is not enough.';
export const SNAPSHOT_ERROR = 'Enter an ID such as snap-0123456789abcdef0.';
const PREFERENCE_WITH_TARGET_ERROR =
  'Choose "Use reserved only", or empty the reservation and the group.';

interface NumberRange {
  minimum: number;
  maximum: number;
}

export type Encryption = 'default' | 'on' | 'off';

export interface VolumeSettingsDraft {
  type: VolumeType;
  iops: string;
  throughput: string;
  encryption: Encryption;
  kmsKeyArn: string;
  /** What the last change of the type removed, in words. */
  droppedNote: string | null;
}

export interface VolumeDraft extends VolumeSettingsDraft {
  name: string;
  size: string;
  snapshotId: string;
}

/** Empty: the default of the service. */
export interface LaunchDraft {
  monitoring: Monitoring | '';
  keyPairName: string;
  instanceProfileArn: string;
  reservationPreference: ReservationPreference | '';
  reservationId: string;
  reservationGroupArn: string;
}

export interface CapacityFormValues {
  name: string;
  description: string;
  role: ServiceRoleChoice;
  operatingSystem: OperatingSystem;
  instanceTypes: string[];
  vpc: VpcValues;
  /** In GiB. Empty: the default of the service, as for the amounts of the two times. */
  rootVolumeFreeSpace: string;
  volumes: VolumeDraft[];
  idleInstanceTimeout: DurationValue;
  maxLifetime: DurationValue;
  launch: LaunchDraft;
  rootVolume: VolumeSettingsDraft;
  /** Not shown as fields, but named in the form. */
  otherLaunchSettings: OtherLaunchSettings;
}

export interface VolumeSettingsErrors {
  iops: string | null;
  throughput: string | null;
  kmsKeyArn: string | null;
}

export interface VolumeErrors extends VolumeSettingsErrors {
  name: string | null;
  size: string | null;
  snapshotId: string | null;
}

export interface CapacityFormErrors {
  name: string | null;
  description: string | null;
  role: string | null;
  instanceTypes: string | null;
  vpc: VpcErrors;
  rootVolumeFreeSpace: string | null;
  /** One entry per volume. */
  volumes: VolumeErrors[];
  idleInstanceTimeout: string | null;
  maxLifetime: string | null;
  launch: Record<
    | 'keyPairName'
    | 'instanceProfileArn'
    | 'reservationPreference'
    | 'reservationId'
    | 'reservationGroupArn',
    string | null
  >;
  rootVolume: VolumeSettingsErrors;
}

/** What each section of the form gets. */
export interface CapacitySectionProps {
  values: CapacityFormValues;
  onChange: (changes: Partial<CapacityFormValues>) => void;
  /** Shown once the form was submitted. */
  errors: CapacityFormErrors | null;
}

const DEFAULT_VOLUME_SETTINGS: VolumeSettingsDraft = {
  type: DEFAULT_VOLUME_TYPE,
  iops: '',
  throughput: '',
  encryption: 'default',
  kmsKeyArn: '',
  droppedNote: null,
};

/** What "Add volume" starts with. */
export function newVolume(): VolumeDraft {
  return {
    ...DEFAULT_VOLUME_SETTINGS,
    ...GP3_DEFAULTS,
    name: suggestName(VOLUME_NAME_PREFIX),
    size: DEFAULT_VOLUME_GIB,
    snapshotId: '',
  };
}

function copyName(name: string): string {
  return `${name.slice(0, MAX_NAME_LENGTH - COPY_SUFFIX.length)}${COPY_SUFFIX}`;
}

const numberText = (value: number | null) => (value === null ? '' : String(value));

function toEncryption(encrypted: boolean | null): Encryption {
  if (encrypted === null) return 'default';
  return encrypted ? 'on' : 'off';
}

function toVolumeSettingsDraft(settings: VolumeSettings | null | undefined): VolumeSettingsDraft {
  if (!settings) return DEFAULT_VOLUME_SETTINGS;
  return {
    type: settings.volumeType ?? DEFAULT_VOLUME_TYPE,
    iops: numberText(settings.iops),
    throughput: numberText(settings.throughput),
    encryption: toEncryption(settings.encrypted),
    kmsKeyArn: settings.kmsKeyArn ?? '',
    droppedNote: null,
  };
}

function toLaunchDraft(duplicated: CapacityProvider): LaunchDraft {
  const reservation = duplicated.capacityReservation;
  return {
    monitoring: duplicated.monitoring ?? '',
    keyPairName: duplicated.keyPairName ?? '',
    instanceProfileArn: duplicated.instanceProfileArn ?? '',
    reservationPreference: reservation?.preference ?? '',
    reservationId: reservation?.id ?? '',
    reservationGroupArn: reservation?.resourceGroupArn ?? '',
  };
}

/** Another type. IOPS and throughput belong to the old one, so they go, and a note says so. */
export function withVolumeType<T extends VolumeSettingsDraft>(settings: T, type: VolumeType): T {
  if (type === settings.type) return settings;
  const { iops, throughput } = settings;
  // The defaults of the old type were no choice of the user
  const defaults = settings.type === 'gp3' ? GP3_DEFAULTS : { iops: '', throughput: '' };
  const dropped = [
    ...(iops && iops !== defaults.iops ? [`${iops} IOPS`] : []),
    ...(throughput && throughput !== defaults.throughput ? [`${throughput} MiB/s`] : []),
  ].join(' and ');
  return {
    ...settings,
    type,
    iops: '',
    throughput: '',
    droppedNote: dropped
      ? `Removed: ${dropped}, which belonged to the type ${settings.type}.`
      : settings.droppedNote,
  };
}

/** What the console fills in for a new capacity provider. */
export function newCapacityFormValues(defaultRoleName: string): CapacityFormValues {
  return {
    name: suggestName(NAME_PREFIX),
    description: '',
    role: { mode: 'new', roleName: defaultRoleName },
    operatingSystem: 'LINUX_X86_64',
    instanceTypes: [DEFAULT_INSTANCE_TYPE],
    vpc: vpcValues(null),
    rootVolumeFreeSpace: '',
    volumes: [newVolume()],
    idleInstanceTimeout: durationOf(DEFAULT_IDLE_TIMEOUT_SECONDS),
    maxLifetime: durationOf(DEFAULT_MAX_LIFETIME_SECONDS),
    launch: {
      monitoring: '',
      keyPairName: '',
      instanceProfileArn: '',
      reservationPreference: 'none',
      reservationId: '',
      reservationGroupArn: '',
    },
    rootVolume: DEFAULT_VOLUME_SETTINGS,
    otherLaunchSettings: {},
  };
}

/** The settings of the capacity provider that is duplicated. */
export function duplicateFormValues(
  defaultRoleName: string,
  duplicated: CapacityProvider,
): CapacityFormValues {
  const { operatorRoleArn: roleArn, rootVolume } = duplicated;
  return {
    name: copyName(duplicated.name),
    description: duplicated.description ?? '',
    role: roleArn ? { mode: 'existing', roleArn } : { mode: 'new', roleName: defaultRoleName },
    operatingSystem: duplicated.operatingSystem ?? 'LINUX_X86_64',
    instanceTypes: duplicated.instanceTypes,
    vpc: vpcValues(duplicated),
    rootVolumeFreeSpace: numberText(rootVolume?.freeSpaceGiB ?? null),
    volumes: duplicated.volumes.map((volume) => ({
      ...toVolumeSettingsDraft(volume),
      name: volume.name,
      size: numberText(volume.sizeGiB),
      snapshotId: volume.snapshotId ?? '',
    })),
    idleInstanceTimeout: durationOf(duplicated.idleInstanceTimeoutSeconds),
    maxLifetime: durationOf(duplicated.maxLifetimeSeconds),
    launch: toLaunchDraft(duplicated),
    rootVolume: toVolumeSettingsDraft(rootVolume),
    otherLaunchSettings: duplicated.otherLaunchSettings,
  };
}

/** The type of a persistent volume. gp3 starts with its defaults, as a new volume does. */
export function withPersistentVolumeType(volume: VolumeDraft, type: VolumeType): VolumeDraft {
  if (type === volume.type) return volume;
  return { ...withVolumeType(volume, type), ...(type === 'gp3' ? GP3_DEFAULTS : {}) };
}

export function hasNestedVirtualization({ otherLaunchSettings }: CapacityFormValues): boolean {
  return otherLaunchSettings.cpuOptions?.nestedVirtualization === 'ENABLED';
}

/** "Enable nested virtualization" is the only CPU option that there is. */
export function withNestedVirtualization(
  settings: OtherLaunchSettings,
  isEnabled: boolean,
): OtherLaunchSettings {
  const others = { ...settings };
  delete others.cpuOptions;
  return isEnabled ? { ...others, cpuOptions: { nestedVirtualization: 'ENABLED' } } : others;
}

function isWholeNumber(text: string, minimum: number, maximum: number): boolean {
  if (!WHOLE_NUMBER_PATTERN.test(text)) return false;
  return Number(text) >= minimum && Number(text) <= maximum;
}

function lifecycleError(value: DurationValue): string | null {
  if (!value.amount) return null;
  const seconds = durationToSeconds(value);
  if (seconds === null) return 'Enter a whole number.';
  if (seconds < MIN_LIFECYCLE_SECONDS) return 'Enter at least 1 minute.';
  return seconds > MAX_LIFECYCLE_SECONDS ? 'Enter at most 14 days (336 hours).' : null;
}

function nameError(name: string): string | null {
  if (!name) return 'Enter a name.';
  return NAME_PATTERN.test(name) ? null : NAME_CONSTRAINT;
}

export function instanceTypesError({ length }: readonly string[]): string | null {
  if (length === 0) return 'Choose at least one instance type.';
  return length > MAX_INSTANCE_TYPES ? `Choose up to ${MAX_INSTANCE_TYPES} instance types.` : null;
}

function volumeNameError(name: string, otherNames: readonly string[]): string | null {
  if (!name) return 'Enter a name.';
  if (!VOLUME_NAME_PATTERN.test(name)) {
    return 'Start with a letter. Use up to 48 letters, numbers, underscores (_) and hyphens (-).';
  }
  return otherNames.includes(name) ? 'Names must be unique.' : null;
}

const sizeError = (size: string) => (isWholeNumber(size, 1, MAX_VOLUME_GIB) ? null : SIZE_ERROR);

function rangeText({ minimum, maximum }: NumberRange): string {
  return `from ${minimum.toLocaleString('en-US')} to ${maximum.toLocaleString('en-US')}`;
}

function rangeError(text: string, range: NumberRange): string | null {
  if (!text || isWholeNumber(text, range.minimum, range.maximum)) return null;
  return `Enter a whole number ${rangeText(range)}.`;
}

export function takesIops(type: VolumeType): boolean {
  return IOPS_RANGES[type] !== undefined;
}

export function iopsConstraint(type: VolumeType): string {
  const range = IOPS_RANGES[type];
  return range ? `A whole number ${rangeText(range)} for ${type}.` : 'Only for gp3, io1 and io2.';
}

function iopsError({ type, iops }: VolumeSettingsDraft): string | null {
  if (!iops) return null;
  const range = IOPS_RANGES[type];
  return range ? rangeError(iops, range) : `Empty this field. ${type} volumes take no IOPS.`;
}

/** What the console says about the IOPS of a persistent volume. */
export function volumeIopsConstraint(type: VolumeType): string {
  const range = IOPS_RANGES[type];
  if (!range) return iopsConstraint(type);
  const [minimum, maximum] = [range.minimum, range.maximum].map((limit) =>
    limit.toLocaleString('en-US'),
  );
  return `Value must be between ${minimum} - ${maximum}.`;
}

export const THROUGHPUT_CONSTRAINT = `In MiB/s, ${rangeText(THROUGHPUT_RANGE)}. Only for gp3.`;

function throughputError({ type, throughput }: VolumeSettingsDraft): string | null {
  if (!throughput) return null;
  return type === 'gp3'
    ? rangeError(throughput, THROUGHPUT_RANGE)
    : `Empty this field. ${type} volumes take no throughput.`;
}

function patternError(text: string, pattern: RegExp, message: string): string | null {
  return !text || pattern.test(text) ? null : message;
}

function volumeSettingsErrors(settings: VolumeSettingsDraft): VolumeSettingsErrors {
  return {
    iops: iopsError(settings),
    throughput: throughputError(settings),
    kmsKeyArn: patternError(settings.kmsKeyArn, KMS_KEY_ARN_PATTERN, KMS_KEY_ERROR),
  };
}

export function volumeErrors(volume: VolumeDraft, otherNames: readonly string[]): VolumeErrors {
  return {
    ...volumeSettingsErrors(volume),
    name: volumeNameError(volume.name, otherNames),
    size: sizeError(volume.size),
    snapshotId: patternError(volume.snapshotId, SNAPSHOT_ID_PATTERN, SNAPSHOT_ERROR),
  };
}

/** AWS takes "Open" and "None" only without a reservation or a group to run in. */
function preferenceError(launch: LaunchDraft): string | null {
  const { reservationPreference, reservationId, reservationGroupArn } = launch;
  const hasTarget = Boolean(reservationId || reservationGroupArn);
  const isRefused = reservationPreference === 'open' || reservationPreference === 'none';
  return hasTarget && isRefused ? PREFERENCE_WITH_TARGET_ERROR : null;
}

function reservationGroupError(launch: LaunchDraft): string | null {
  if (launch.reservationId && launch.reservationGroupArn) {
    return 'Enter a Capacity Reservation ID or a resource group ARN, not both.';
  }
  return patternError(
    launch.reservationGroupArn,
    RESOURCE_GROUP_ARN_PATTERN,
    'Enter the ARN of a resource group.',
  );
}

function launchErrors(launch: LaunchDraft): CapacityFormErrors['launch'] {
  return {
    keyPairName: patternError(
      launch.keyPairName,
      KEY_PAIR_NAME_PATTERN,
      'Enter up to 255 ASCII characters, without a space at the start or the end.',
    ),
    instanceProfileArn: patternError(
      launch.instanceProfileArn,
      INSTANCE_PROFILE_ARN_PATTERN,
      'Enter the ARN of an instance profile.',
    ),
    reservationPreference: preferenceError(launch),
    reservationId: patternError(
      launch.reservationId,
      RESERVATION_ID_PATTERN,
      'Enter an ID such as cr-0123456789abcdef0.',
    ),
    reservationGroupArn: reservationGroupError(launch),
  };
}

export function validateCapacityForm(values: CapacityFormValues): CapacityFormErrors {
  const { description, rootVolumeFreeSpace, volumes } = values;
  return {
    name: nameError(values.name),
    description: description.length > MAX_DESCRIPTION_LENGTH ? DESCRIPTION_CONSTRAINT : null,
    role: serviceRoleError(values.role),
    instanceTypes: instanceTypesError(values.instanceTypes),
    vpc: validateVpc(values.vpc),
    rootVolumeFreeSpace: rangeError(rootVolumeFreeSpace, FREE_SPACE_RANGE),
    volumes: volumes.map((volume, index) =>
      volumeErrors(
        volume,
        volumes.slice(0, index).map(({ name }) => name),
      ),
    ),
    idleInstanceTimeout: lifecycleError(values.idleInstanceTimeout),
    maxLifetime: lifecycleError(values.maxLifetime),
    launch: launchErrors(values.launch),
    rootVolume: volumeSettingsErrors(values.rootVolume),
  };
}

/** Whether a message is anywhere in these errors. */
export function hasError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return Boolean(error);
  return Object.values(error).some(hasError);
}

/** Whether a setting that the console has no field for is not the default of the service. */
export function hasAdditionalSettings({ launch, rootVolume }: CapacityFormValues): boolean {
  const { type, iops, throughput, kmsKeyArn, encryption } = rootVolume;
  return (
    Boolean(launch.monitoring || iops || throughput || kmsKeyArn) ||
    encryption !== 'default' ||
    type !== DEFAULT_VOLUME_TYPE
  );
}

function toVolumeSettingsInput(settings: VolumeSettingsDraft): VolumeSettingsInput {
  const { type, iops, throughput, encryption, kmsKeyArn } = settings;
  return {
    volumeType: type,
    ...(iops ? { iops: Number(iops) } : {}),
    ...(throughput ? { throughput: Number(throughput) } : {}),
    ...(encryption === 'default' ? {} : { encrypted: encryption === 'on' }),
    ...(kmsKeyArn ? { kmsKeyArn } : {}),
  };
}

type LaunchInput = Pick<
  CreateCapacityProviderInput,
  'monitoring' | 'keyPairName' | 'instanceProfileArn' | 'capacityReservation'
>;

function toLaunchInput(launch: LaunchDraft): LaunchInput {
  const { monitoring, keyPairName, instanceProfileArn } = launch;
  const { reservationPreference, reservationId, reservationGroupArn } = launch;
  const capacityReservation = {
    ...(reservationPreference ? { preference: reservationPreference } : {}),
    ...(reservationId ? { id: reservationId } : {}),
    ...(reservationGroupArn ? { resourceGroupArn: reservationGroupArn } : {}),
  };
  return {
    ...(monitoring ? { monitoring } : {}),
    ...(keyPairName ? { keyPairName } : {}),
    ...(instanceProfileArn ? { instanceProfileArn } : {}),
    ...(Object.keys(capacityReservation).length > 0 ? { capacityReservation } : {}),
  };
}

function toRootVolumeInput({
  rootVolume,
  rootVolumeFreeSpace,
}: CapacityFormValues): Pick<CreateCapacityProviderInput, 'rootVolume'> {
  const { volumeType, ...settings } = toVolumeSettingsInput(rootVolume);
  const others = {
    ...settings,
    ...(rootVolumeFreeSpace ? { freeSpaceGiB: Number(rootVolumeFreeSpace) } : {}),
  };
  const isDefault = volumeType === DEFAULT_VOLUME_TYPE && Object.keys(others).length === 0;
  return isDefault ? {} : { rootVolume: { volumeType, ...others } };
}

export function toCreateCapacityProviderInput(
  values: CapacityFormValues,
): WithRole<CreateCapacityProviderInput, 'operatorRoleArn'> {
  const { description, otherLaunchSettings } = values;
  const idleInstanceTimeoutSeconds = durationToSeconds(values.idleInstanceTimeout);
  const maxLifetimeSeconds = durationToSeconds(values.maxLifetime);
  return {
    name: values.name,
    ...(description ? { description } : {}),
    role: values.role,
    operatingSystem: values.operatingSystem,
    instanceTypes: values.instanceTypes,
    subnetIds: values.vpc.subnetIds,
    securityGroupIds: values.vpc.securityGroupIds,
    ...toLaunchInput(values.launch),
    ...toRootVolumeInput(values),
    volumes: values.volumes.map((volume) => ({
      name: volume.name,
      sizeGiB: Number(volume.size),
      ...toVolumeSettingsInput(volume),
      ...(volume.snapshotId ? { snapshotId: volume.snapshotId } : {}),
    })),
    ...(idleInstanceTimeoutSeconds === null ? {} : { idleInstanceTimeoutSeconds }),
    ...(maxLifetimeSeconds === null ? {} : { maxLifetimeSeconds }),
    ...(Object.keys(otherLaunchSettings).length > 0 ? { otherLaunchSettings } : {}),
  };
}
