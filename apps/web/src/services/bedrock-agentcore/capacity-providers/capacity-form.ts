import {
  type ServiceRoleChoice,
  serviceRoleError,
  type WithRole,
} from '../components/service-role';
import { validateVpc, type VpcErrors, type VpcValues, vpcValues } from '../components/vpc-values';
import type {
  CapacityProvider,
  CreateCapacityProviderInput,
  OperatingSystem,
  VolumeType,
} from './capacity-types';

const NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]{0,47}$/;
const VOLUME_NAME_PATTERN = /^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const MAX_NAME_LENGTH = 48;
const COPY_SUFFIX = '_copy';
const MAX_INSTANCE_TYPES = 30;
const MAX_VOLUME_GIB = 65_536;
const MIN_LIFECYCLE_SECONDS = 60;
const MAX_LIFECYCLE_SECONDS = 1_209_600;

export const MAX_VOLUMES = 5;
export const MAX_DESCRIPTION_LENGTH = 4096;
export const ROLE_NAME_PREFIX = 'AmazonBedrockAgentCoreCapacityRole';
export const NAME_CONSTRAINT =
  'Start with a letter. Use up to 48 letters, numbers and underscores (_).';
export const DESCRIPTION_CONSTRAINT = 'Up to 4,096 characters.';
export const SIZE_ERROR = 'Enter a whole number from 1 to 65,536.';
const LIFECYCLE_ERROR = 'Enter a whole number from 60 to 1,209,600.';

export interface VolumeDraft {
  name: string;
  size: string;
  type: VolumeType;
}

export interface CapacityFormValues {
  name: string;
  description: string;
  role: ServiceRoleChoice;
  operatingSystem: OperatingSystem;
  instanceTypes: string[];
  vpc: VpcValues;
  /** In GiB. Empty: the default of the service, as for the two times. */
  rootVolumeFreeSpace: string;
  volumes: VolumeDraft[];
  /** In seconds. */
  idleInstanceTimeout: string;
  maxLifetime: string;
}

export interface CapacityFormErrors {
  name: string | null;
  description: string | null;
  role: string | null;
  instanceTypes: string | null;
  vpc: VpcErrors;
  rootVolumeFreeSpace: string | null;
  /** One entry per row. */
  volumeNames: (string | null)[];
  volumeSizes: (string | null)[];
  idleInstanceTimeout: string | null;
  maxLifetime: string | null;
}

export const NEW_VOLUME: VolumeDraft = { name: '', size: '', type: 'gp3' };

function copyName(name: string): string {
  return `${name.slice(0, MAX_NAME_LENGTH - COPY_SUFFIX.length)}${COPY_SUFFIX}`;
}

const numberText = (value: number | null) => (value === null ? '' : String(value));

/** Empty, or filled with the settings of the capacity provider that is duplicated. */
export function capacityFormValues(
  defaultRoleName: string,
  duplicated?: CapacityProvider,
): CapacityFormValues {
  const roleArn = duplicated?.operatorRoleArn;
  return {
    name: duplicated ? copyName(duplicated.name) : '',
    description: duplicated?.description ?? '',
    role: roleArn ? { mode: 'existing', roleArn } : { mode: 'new', roleName: defaultRoleName },
    operatingSystem: duplicated?.operatingSystem ?? 'LINUX_ARM64',
    instanceTypes: duplicated?.instanceTypes ?? [],
    vpc: vpcValues(duplicated ?? null),
    rootVolumeFreeSpace: numberText(duplicated?.rootVolumeFreeSpaceGiB ?? null),
    volumes: (duplicated?.volumes ?? []).map(({ name, sizeGiB, volumeType }) => ({
      name,
      size: numberText(sizeGiB),
      type: volumeType ?? 'gp3',
    })),
    idleInstanceTimeout: numberText(duplicated?.idleInstanceTimeoutSeconds ?? null),
    maxLifetime: numberText(duplicated?.maxLifetimeSeconds ?? null),
  };
}

function isWholeNumber(text: string, minimum: number, maximum: number): boolean {
  if (!WHOLE_NUMBER_PATTERN.test(text)) return false;
  return Number(text) >= minimum && Number(text) <= maximum;
}

function lifecycleError(text: string): string | null {
  if (!text) return null;
  return isWholeNumber(text, MIN_LIFECYCLE_SECONDS, MAX_LIFECYCLE_SECONDS) ? null : LIFECYCLE_ERROR;
}

function nameError(name: string): string | null {
  if (!name) return 'Enter a name.';
  return NAME_PATTERN.test(name) ? null : NAME_CONSTRAINT;
}

function instanceTypesError({ length }: readonly string[]): string | null {
  if (length === 0) return 'Choose at least one instance type.';
  return length > MAX_INSTANCE_TYPES ? `Choose up to ${MAX_INSTANCE_TYPES} instance types.` : null;
}

function volumeNameError({ name }: VolumeDraft, index: number, volumes: readonly VolumeDraft[]) {
  if (!name) return 'Enter a name.';
  if (!VOLUME_NAME_PATTERN.test(name)) {
    return 'Start with a letter. Use up to 48 letters, numbers, underscores (_) and hyphens (-).';
  }
  const isRepeated = volumes.findIndex((volume) => volume.name === name) < index;
  return isRepeated ? 'Names must be unique.' : null;
}

const sizeError = (size: string) => (isWholeNumber(size, 1, MAX_VOLUME_GIB) ? null : SIZE_ERROR);

export function validateCapacityForm(values: CapacityFormValues): CapacityFormErrors {
  const { description, rootVolumeFreeSpace, volumes } = values;
  return {
    name: nameError(values.name),
    description: description.length > MAX_DESCRIPTION_LENGTH ? DESCRIPTION_CONSTRAINT : null,
    role: serviceRoleError(values.role),
    instanceTypes: instanceTypesError(values.instanceTypes),
    vpc: validateVpc(values.vpc),
    rootVolumeFreeSpace: rootVolumeFreeSpace ? sizeError(rootVolumeFreeSpace) : null,
    volumeNames: volumes.map(volumeNameError),
    volumeSizes: volumes.map(({ size }) => sizeError(size)),
    idleInstanceTimeout: lifecycleError(values.idleInstanceTimeout),
    maxLifetime: lifecycleError(values.maxLifetime),
  };
}

export function hasCapacityFormErrors(errors: CapacityFormErrors): boolean {
  return Object.values(errors).some((error) =>
    typeof error === 'object' && error !== null ? Object.values(error).some(Boolean) : error,
  );
}

export function toCreateCapacityProviderInput(
  values: CapacityFormValues,
  duplicateOf?: string,
): WithRole<CreateCapacityProviderInput, 'operatorRoleArn'> {
  const { description, rootVolumeFreeSpace, idleInstanceTimeout, maxLifetime } = values;
  return {
    name: values.name,
    ...(description ? { description } : {}),
    role: values.role,
    operatingSystem: values.operatingSystem,
    instanceTypes: values.instanceTypes,
    subnetIds: values.vpc.subnetIds,
    securityGroupIds: values.vpc.securityGroupIds,
    ...(rootVolumeFreeSpace ? { rootVolumeFreeSpaceGiB: Number(rootVolumeFreeSpace) } : {}),
    volumes: values.volumes.map(({ name, size, type }) => ({
      name,
      sizeGiB: Number(size),
      volumeType: type,
    })),
    ...(idleInstanceTimeout ? { idleInstanceTimeoutSeconds: Number(idleInstanceTimeout) } : {}),
    ...(maxLifetime ? { maxLifetimeSeconds: Number(maxLifetime) } : {}),
    ...(duplicateOf ? { duplicateOf } : {}),
  };
}
