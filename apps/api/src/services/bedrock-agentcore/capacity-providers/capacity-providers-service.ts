import {
  type CapacityProviderSummary,
  type CapacityReservationSpecification,
  CreateCapacityProviderCommand,
  DeleteCapacityProviderCommand,
  type Ec2Configuration,
  type GetCapacityProviderCommandOutput,
  GetCapacityProviderCommand,
  type LaunchParameters,
  ListAgentRuntimeVersionsByCapacityProviderCommand,
  ListCapacityProvidersCommand,
  type RootVolumeConfiguration,
  UpdateCapacityProviderCommand,
  type VolumeConfiguration,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from '../identity-memory/identity-memory-format.js';

export const OPERATING_SYSTEMS = ['LINUX_ARM64', 'LINUX_X86_64'] as const;
export type OperatingSystemName = (typeof OPERATING_SYSTEMS)[number];

export const VOLUME_TYPES = ['gp3', 'gp2', 'io1', 'io2', 'st1', 'sc1', 'standard'] as const;
export type VolumeTypeName = (typeof VOLUME_TYPES)[number];

export const MONITORING_LEVELS = ['BASIC', 'DETAILED'] as const;
export const RESERVATION_PREFERENCES = ['open', 'none', 'capacity-reservations-only'] as const;

/** One row of the list, which tells no more. */
export interface CapacityProviderSummaryDto {
  id: string;
  arn: string;
  name: string;
  status: string | null;
  updatedAt: string | null;
}

/** What the root volume and the persistent volumes have in common. */
export interface VolumeSettingsDto {
  volumeType: string | null;
  iops: number | null;
  /** In MiB/s. */
  throughput: number | null;
  /** Null when it was left to the service, which encrypts then. */
  encrypted: boolean | null;
  kmsKeyArn: string | null;
}

export interface RootVolumeDto extends VolumeSettingsDto {
  freeSpaceGiB: number | null;
}

export interface CapacityProviderVolumeDto extends VolumeSettingsDto {
  name: string;
  sizeGiB: number | null;
  snapshotId: string | null;
}

export interface CapacityReservationDto {
  preference: string | null;
  id: string | null;
  resourceGroupArn: string | null;
}

/** The launch settings that have no field in Playground. A duplicate gets them as they are. */
export type OtherLaunchSettings = Pick<
  LaunchParameters,
  'ephemeralVolumes' | 'licenseSpecifications' | 'propagatedTags' | 'cpuOptions'
>;

export interface CapacityProviderDto extends CapacityProviderSummaryDto {
  description: string | null;
  statusReason: string | null;
  createdAt: string | null;
  operatorRoleArn: string | null;
  operatingSystem: string | null;
  instanceTypes: string[];
  subnetIds: string[];
  securityGroupIds: string[];
  monitoring: string | null;
  keyPairName: string | null;
  instanceProfileArn: string | null;
  capacityReservation: CapacityReservationDto | null;
  rootVolume: RootVolumeDto | null;
  volumes: CapacityProviderVolumeDto[];
  idleInstanceTimeoutSeconds: number | null;
  maxLifetimeSeconds: number | null;
  otherLaunchSettings: OtherLaunchSettings;
}

/** A version of an agent that runs on the capacity provider. */
export interface AttachedAgentVersionDto {
  agentId: string;
  version: string;
  status: string | null;
}

/** Everything that is left out gets the default of the service. */
export interface VolumeSettingsInput {
  volumeType?: VolumeTypeName;
  iops?: number;
  throughput?: number;
  encrypted?: boolean;
  kmsKeyArn?: string;
}

export interface CreateCapacityProviderInput {
  name: string;
  description?: string;
  operatorRoleArn: string;
  operatingSystem: OperatingSystemName;
  instanceTypes: string[];
  subnetIds: string[];
  securityGroupIds: string[];
  monitoring?: (typeof MONITORING_LEVELS)[number];
  keyPairName?: string;
  instanceProfileArn?: string;
  capacityReservation?: {
    preference?: (typeof RESERVATION_PREFERENCES)[number];
    id?: string;
    resourceGroupArn?: string;
  };
  rootVolume?: VolumeSettingsInput & { freeSpaceGiB?: number };
  volumes: (VolumeSettingsInput & { name: string; sizeGiB: number; snapshotId?: string })[];
  idleInstanceTimeoutSeconds?: number;
  maxLifetimeSeconds?: number;
  /** From the capacity provider that is duplicated. */
  otherLaunchSettings?: OtherLaunchSettings;
}

export interface UpdateCapacityProviderInput {
  description: string;
  /** From the capacity provider that the form was opened with. */
  loaded?: { description: string | null };
}

function toSummaryDto(provider: CapacityProviderSummary): CapacityProviderSummaryDto {
  return {
    id: provider.capacityProviderId ?? '',
    arn: provider.capacityProviderArn ?? '',
    name: provider.name ?? '',
    status: provider.status ?? null,
    updatedAt: toIsoString(provider.lastUpdatedAt),
  };
}

function toVolumeSettingsDto(settings: RootVolumeConfiguration | undefined): VolumeSettingsDto {
  return {
    volumeType: settings?.volumeType ?? null,
    iops: settings?.iops ?? null,
    throughput: settings?.throughput ?? null,
    encrypted: settings?.encrypted ?? null,
    kmsKeyArn: settings?.kmsKeyId ?? null,
  };
}

function toReservationDto(
  reservation: CapacityReservationSpecification | undefined,
): CapacityReservationDto | null {
  if (!reservation) return null;
  const { capacityReservationPreference, capacityReservationTarget } = reservation;
  return {
    preference: capacityReservationPreference ?? null,
    id: capacityReservationTarget?.capacityReservationId ?? null,
    resourceGroupArn: capacityReservationTarget?.capacityReservationResourceGroupArn ?? null,
  };
}

function toOtherLaunchSettings(launch: LaunchParameters | undefined): OtherLaunchSettings {
  return {
    ephemeralVolumes: launch?.ephemeralVolumes,
    licenseSpecifications: launch?.licenseSpecifications,
    propagatedTags: launch?.propagatedTags,
    cpuOptions: launch?.cpuOptions,
  };
}

export function toCapacityProviderDto(
  provider: GetCapacityProviderCommandOutput,
): CapacityProviderDto {
  const ec2 = provider.computeConfiguration?.ec2Configuration;
  const launch = ec2?.launchTemplateSource?.launchParameters;
  return {
    ...toSummaryDto(provider),
    description: provider.description ?? null,
    statusReason: provider.statusReason ?? null,
    createdAt: toIsoString(provider.createdAt),
    operatorRoleArn: provider.permissionsConfiguration?.capacityProviderOperatorRoleArn ?? null,
    operatingSystem: launch?.operatingSystem ?? null,
    instanceTypes: listOf(launch?.instanceRequirements?.allowedInstanceTypes),
    subnetIds: listOf(ec2?.vpcConfiguration?.subnets),
    securityGroupIds: listOf(ec2?.vpcConfiguration?.securityGroups),
    monitoring: launch?.monitoring ?? null,
    keyPairName: launch?.sshKeyName ?? null,
    instanceProfileArn: launch?.instanceProfileArn ?? null,
    capacityReservation: toReservationDto(launch?.capacityReservationSpecification),
    rootVolume: ec2?.rootVolume
      ? {
          ...toVolumeSettingsDto(ec2.rootVolume),
          freeSpaceGiB: ec2.rootVolume.freeSpaceGiB ?? null,
        }
      : null,
    volumes: listOf(ec2?.volumes).map(({ ebsConfiguration }) => ({
      ...toVolumeSettingsDto(ebsConfiguration),
      name: ebsConfiguration?.name ?? '',
      sizeGiB: ebsConfiguration?.sizeGiB ?? null,
      snapshotId: ebsConfiguration?.snapshotId ?? null,
    })),
    idleInstanceTimeoutSeconds: ec2?.lifecycleConfiguration?.idleInstanceTimeout ?? null,
    maxLifetimeSeconds: ec2?.lifecycleConfiguration?.maxLifetime ?? null,
    otherLaunchSettings: toOtherLaunchSettings(launch),
  };
}

function toVolume({
  kmsKeyArn,
  ...volume
}: CreateCapacityProviderInput['volumes'][number]): VolumeConfiguration {
  return { ebsConfiguration: { ...volume, kmsKeyId: kmsKeyArn } };
}

function toReservation({
  preference,
  id,
  resourceGroupArn,
}: NonNullable<
  CreateCapacityProviderInput['capacityReservation']
>): CapacityReservationSpecification {
  const hasTarget = id !== undefined || resourceGroupArn !== undefined;
  return {
    capacityReservationPreference: preference,
    capacityReservationTarget: hasTarget
      ? { capacityReservationId: id, capacityReservationResourceGroupArn: resourceGroupArn }
      : undefined,
  };
}

function toRootVolume({
  kmsKeyArn,
  ...rootVolume
}: NonNullable<CreateCapacityProviderInput['rootVolume']>): RootVolumeConfiguration {
  return { ...rootVolume, kmsKeyId: kmsKeyArn };
}

export function toEc2Configuration(input: CreateCapacityProviderInput): Ec2Configuration {
  const { idleInstanceTimeoutSeconds, maxLifetimeSeconds, volumes } = input;
  const launchParameters: LaunchParameters = {
    ...input.otherLaunchSettings,
    operatingSystem: input.operatingSystem,
    instanceRequirements: { allowedInstanceTypes: input.instanceTypes },
    monitoring: input.monitoring,
    sshKeyName: input.keyPairName,
    instanceProfileArn: input.instanceProfileArn,
    capacityReservationSpecification:
      input.capacityReservation && toReservation(input.capacityReservation),
  };
  const hasLifecycle = idleInstanceTimeoutSeconds !== undefined || maxLifetimeSeconds !== undefined;
  return {
    launchTemplateSource: { launchParameters },
    vpcConfiguration: { subnets: input.subnetIds, securityGroups: input.securityGroupIds },
    rootVolume: input.rootVolume && toRootVolume(input.rootVolume),
    volumes: volumes.length > 0 ? volumes.map(toVolume) : undefined,
    lifecycleConfiguration: hasLifecycle
      ? { idleInstanceTimeout: idleInstanceTimeoutSeconds, maxLifetime: maxLifetimeSeconds }
      : undefined,
  };
}

export async function listCapacityProviders(
  context: AgentCoreContext,
): Promise<CapacityProviderSummaryDto[]> {
  const providers: CapacityProviderSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(new ListCapacityProvidersCommand({ nextToken }));
    providers.push(...listOf(response.capacityProviders).map(toSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return providers;
}

export async function getCapacityProvider(
  context: AgentCoreContext,
  id: string,
): Promise<CapacityProviderDto> {
  return toCapacityProviderDto(
    await context.control().send(new GetCapacityProviderCommand({ capacityProviderId: id })),
  );
}

export async function createCapacityProvider(
  context: AgentCoreContext,
  input: CreateCapacityProviderInput,
): Promise<CapacityProviderSummaryDto> {
  const { capacityProviderId, capacityProviderArn, name, status } = await context.control().send(
    new CreateCapacityProviderCommand({
      name: input.name,
      description: input.description,
      permissionsConfiguration: { capacityProviderOperatorRoleArn: input.operatorRoleArn },
      computeConfiguration: { ec2Configuration: toEc2Configuration(input) },
    }),
  );
  return toSummaryDto({
    capacityProviderId,
    capacityProviderArn,
    name,
    status,
    lastUpdatedAt: undefined,
  });
}

/** The service changes nothing but the description. */
export async function updateCapacityProvider(
  context: AgentCoreContext,
  id: string,
  { description, loaded }: UpdateCapacityProviderInput,
): Promise<CapacityProviderDto> {
  const current = await getCapacityProvider(context, id);
  assertLoadedState(`Capacity provider ${current.name}`, loaded, {
    description: current.description,
  });
  await context.control().send(
    new UpdateCapacityProviderCommand({
      capacityProviderId: id,
      description: { optionalValue: description },
    }),
  );
  return getCapacityProvider(context, id);
}

/** Refused by the service while a version of an agent names the capacity provider. */
export async function deleteCapacityProvider(context: AgentCoreContext, id: string): Promise<void> {
  await context.control().send(new DeleteCapacityProviderCommand({ capacityProviderId: id }));
}

export async function listAttachedAgentVersions(
  context: AgentCoreContext,
  id: string,
): Promise<AttachedAgentVersionDto[]> {
  const versions: AttachedAgentVersionDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(
      new ListAgentRuntimeVersionsByCapacityProviderCommand({
        capacityProviderId: id,
        nextToken,
      }),
    );
    versions.push(
      ...listOf(response.agentRuntimes).map((runtime) => ({
        agentId: runtime.agentRuntimeArn?.split('/').at(-1) ?? '',
        version: runtime.agentRuntimeVersion ?? '',
        status: runtime.status ?? null,
      })),
    );
    nextToken = response.nextToken;
  } while (nextToken);
  return versions;
}
