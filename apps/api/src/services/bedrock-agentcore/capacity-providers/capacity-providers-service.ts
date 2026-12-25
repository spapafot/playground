import {
  type CapacityProviderSummary,
  CreateCapacityProviderCommand,
  DeleteCapacityProviderCommand,
  type Ec2Configuration,
  type GetCapacityProviderCommandOutput,
  GetCapacityProviderCommand,
  type LaunchParameters,
  ListAgentRuntimeVersionsByCapacityProviderCommand,
  ListCapacityProvidersCommand,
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

/** The settings that Playground shows and changes; the others are named in `otherSettings`. */
const KNOWN_LAUNCH_KEYS = ['operatingSystem', 'instanceRequirements'];
const KNOWN_ROOT_VOLUME_KEYS = ['freeSpaceGiB', 'volumeType'];
const KNOWN_VOLUME_KEYS = ['name', 'sizeGiB', 'volumeType'];

/** One row of the list, which tells no more. */
export interface CapacityProviderSummaryDto {
  id: string;
  arn: string;
  name: string;
  status: string | null;
  updatedAt: string | null;
}

export interface CapacityProviderVolumeDto {
  name: string;
  sizeGiB: number | null;
  volumeType: string | null;
}

export interface CapacityProviderDto extends CapacityProviderSummaryDto {
  description: string | null;
  statusReason: string | null;
  createdAt: string | null;
  operatorRoleArn: string | null;
  operatingSystem: string | null;
  instanceTypes: string[];
  subnetIds: string[];
  securityGroupIds: string[];
  rootVolumeFreeSpaceGiB: number | null;
  volumes: CapacityProviderVolumeDto[];
  idleInstanceTimeoutSeconds: number | null;
  maxLifetimeSeconds: number | null;
  /** The names of stored settings that have no field in Playground, such as "monitoring". */
  otherSettings: string[];
}

/** A version of an agent that runs on the capacity provider. */
export interface AttachedAgentVersionDto {
  agentId: string;
  version: string;
  status: string | null;
}

export interface CreateCapacityProviderInput {
  name: string;
  description?: string;
  operatorRoleArn: string;
  operatingSystem: OperatingSystemName;
  instanceTypes: string[];
  subnetIds: string[];
  securityGroupIds: string[];
  /** Omitted: the service's defaults. */
  rootVolumeFreeSpaceGiB?: number;
  volumes: { name: string; sizeGiB: number; volumeType: VolumeTypeName }[];
  idleInstanceTimeoutSeconds?: number;
  maxLifetimeSeconds?: number;
  /** The capacity provider that is duplicated, for the settings that the form does not have. */
  duplicateOf?: string;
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

function hasOtherKeys(settings: object | undefined, known: readonly string[]): boolean {
  return Object.keys(settings ?? {}).some((key) => !known.includes(key));
}

function otherSettingsOf(ec2: Ec2Configuration | undefined): string[] {
  const launch = ec2?.launchTemplateSource?.launchParameters;
  const volumes = listOf(ec2?.volumes);
  return [
    ...Object.keys(launch ?? {}).filter((key) => !KNOWN_LAUNCH_KEYS.includes(key)),
    ...(hasOtherKeys(ec2?.rootVolume, KNOWN_ROOT_VOLUME_KEYS) ? ['rootVolume'] : []),
    ...(volumes.some((volume) => hasOtherKeys(volume.ebsConfiguration, KNOWN_VOLUME_KEYS))
      ? ['volumes']
      : []),
  ];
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
    rootVolumeFreeSpaceGiB: ec2?.rootVolume?.freeSpaceGiB ?? null,
    volumes: listOf(ec2?.volumes).map(({ ebsConfiguration }) => ({
      name: ebsConfiguration?.name ?? '',
      sizeGiB: ebsConfiguration?.sizeGiB ?? null,
      volumeType: ebsConfiguration?.volumeType ?? null,
    })),
    idleInstanceTimeoutSeconds: ec2?.lifecycleConfiguration?.idleInstanceTimeout ?? null,
    maxLifetimeSeconds: ec2?.lifecycleConfiguration?.maxLifetime ?? null,
    otherSettings: otherSettingsOf(ec2),
  };
}

/** A volume of another type can't take over the performance settings of the duplicated one. */
function toVolume(
  volume: CreateCapacityProviderInput['volumes'][number],
  duplicated: readonly VolumeConfiguration[],
): VolumeConfiguration {
  const source = duplicated.find(
    ({ ebsConfiguration }) =>
      ebsConfiguration?.name === volume.name && ebsConfiguration.volumeType === volume.volumeType,
  );
  return { ebsConfiguration: { ...source?.ebsConfiguration, ...volume } };
}

/** The user's settings on top of those of the duplicated capacity provider. */
export function toEc2Configuration(
  input: CreateCapacityProviderInput,
  duplicated?: Ec2Configuration,
): Ec2Configuration {
  const { idleInstanceTimeoutSeconds, maxLifetimeSeconds, rootVolumeFreeSpaceGiB } = input;
  const launchParameters: LaunchParameters = {
    ...duplicated?.launchTemplateSource?.launchParameters,
    operatingSystem: input.operatingSystem,
    instanceRequirements: { allowedInstanceTypes: input.instanceTypes },
  };
  const rootVolume = { ...duplicated?.rootVolume, freeSpaceGiB: rootVolumeFreeSpaceGiB };
  const hasRootVolume = Object.values(rootVolume).some((value) => value !== undefined);
  const hasLifecycle = idleInstanceTimeoutSeconds !== undefined || maxLifetimeSeconds !== undefined;
  return {
    launchTemplateSource: { launchParameters },
    vpcConfiguration: { subnets: input.subnetIds, securityGroups: input.securityGroupIds },
    rootVolume: hasRootVolume ? rootVolume : undefined,
    volumes:
      input.volumes.length > 0
        ? input.volumes.map((volume) => toVolume(volume, listOf(duplicated?.volumes)))
        : undefined,
    lifecycleConfiguration: hasLifecycle
      ? { idleInstanceTimeout: idleInstanceTimeoutSeconds, maxLifetime: maxLifetimeSeconds }
      : undefined,
  };
}

function readCapacityProvider(
  context: AgentCoreContext,
  id: string,
): Promise<GetCapacityProviderCommandOutput> {
  return context.control().send(new GetCapacityProviderCommand({ capacityProviderId: id }));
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
  return toCapacityProviderDto(await readCapacityProvider(context, id));
}

export async function createCapacityProvider(
  context: AgentCoreContext,
  input: CreateCapacityProviderInput,
): Promise<CapacityProviderSummaryDto> {
  const duplicated = input.duplicateOf
    ? await readCapacityProvider(context, input.duplicateOf)
    : undefined;
  const { capacityProviderId, capacityProviderArn, name, status } = await context.control().send(
    new CreateCapacityProviderCommand({
      name: input.name,
      description: input.description,
      permissionsConfiguration: { capacityProviderOperatorRoleArn: input.operatorRoleArn },
      computeConfiguration: {
        ec2Configuration: toEc2Configuration(
          input,
          duplicated?.computeConfiguration?.ec2Configuration,
        ),
      },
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
