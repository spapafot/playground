import {
  CreateClusterCommand,
  DeleteClusterCommand,
  DescribeCapacityProvidersCommand,
  DescribeClustersCommand,
  ListClustersCommand,
  UpdateClusterCommand,
  type Cluster,
  type ClusterConfiguration,
  type ClusterField,
  type ClusterSetting,
  type ExecuteCommandLogConfiguration,
  type ExecuteCommandLogging,
} from '@aws-sdk/client-ecs';
import { withRollback } from '../../shared/with-rollback.js';
import { ensureNamespace, namespaceName } from '../cloud-map/namespaces-service.js';
import type { EcsContext } from '../ecs-context.js';
import { explainEmulatorLimit } from '../emulator-limit.js';
import {
  arnName,
  chunk,
  conflict,
  fromSdkStrategy,
  fromSdkTags,
  notFound,
  replaceTags,
  toOptionalSdkTags,
  type CapacityProviderStrategyItem,
  type TagMap,
} from '../ecs-common.js';

const DESCRIBE_CLUSTERS_LIMIT = 100;
const CONTAINER_INSIGHTS_SETTING = 'containerInsights';
const ACTIVE_STATUS = 'ACTIVE';
const DRAINING_SERVICE_STATISTICS = new Set([
  'drainingEC2ServiceCount',
  'drainingFargateServiceCount',
  'drainingExternalServiceCount',
  'drainingManagedInstancesServiceCount',
]);
/** What "Fargate only" gives a new cluster, as the console does. */
export const FARGATE_CAPACITY_PROVIDERS = ['FARGATE', 'FARGATE_SPOT'];
const FARGATE_DEFAULT_STRATEGY = [{ capacityProvider: 'FARGATE', weight: 1, base: 0 }];

export type ContainerInsights = 'enhanced' | 'enabled' | 'disabled';
export type ExecuteCommandLoggingMode = 'DEFAULT' | 'OVERRIDE' | 'NONE';

export interface ExecuteCommandSettings {
  kmsKeyId: string | null;
  logging: ExecuteCommandLoggingMode;
  /** Set only for OVERRIDE. */
  cloudWatchLogGroupName: string | null;
  s3BucketName: string | null;
  s3KeyPrefix: string | null;
}

export interface ManagedStorageSettings {
  kmsKeyId: string | null;
  fargateEphemeralStorageKmsKeyId: string | null;
}

export interface ClusterSummary {
  clusterName: string;
  clusterArn: string;
  status: string;
  activeServicesCount: number;
  runningTasksCount: number;
  pendingTasksCount: number;
  registeredContainerInstancesCount: number;
  /** The cluster's containerInsights setting; null when the cluster has none. */
  containerInsights: string | null;
  capacityProviders: string[];
  defaultCapacityProviderStrategy: CapacityProviderStrategyItem[];
}

export interface CapacityProviderSummary {
  name: string;
  type: string | null;
  status: string | null;
}

export interface ClusterDetail extends ClusterSummary {
  /** Draining services over every launch type; null when the statistics are missing. */
  drainingServicesCount: number | null;
  executeCommand: ExecuteCommandSettings | null;
  managedStorage: ManagedStorageSettings | null;
  /** The Cloud Map namespace that services use for Service Connect unless they name another. */
  defaultNamespace: string | null;
  capacityProviderDetails: CapacityProviderSummary[];
  tags: TagMap;
}

export interface ClusterSettingsInput {
  containerInsights: ContainerInsights;
  /** null leaves ECS Exec out of the configuration. */
  executeCommand: ExecuteCommandSettings | null;
  managedStorage: ManagedStorageSettings | null;
  /** null takes the default namespace away; left out, it stays as it is. */
  defaultNamespace?: string | null;
}

export interface CreateClusterInput extends ClusterSettingsInput {
  clusterName: string;
  tags: TagMap;
}

export function toClusterSummary(cluster: Cluster): ClusterSummary {
  const insights = cluster.settings?.find((setting) => setting.name === CONTAINER_INSIGHTS_SETTING);
  return {
    clusterName: cluster.clusterName ?? arnName(cluster.clusterArn),
    clusterArn: cluster.clusterArn ?? '',
    status: cluster.status ?? '',
    activeServicesCount: cluster.activeServicesCount ?? 0,
    runningTasksCount: cluster.runningTasksCount ?? 0,
    pendingTasksCount: cluster.pendingTasksCount ?? 0,
    registeredContainerInstancesCount: cluster.registeredContainerInstancesCount ?? 0,
    containerInsights: insights?.value ?? null,
    capacityProviders: cluster.capacityProviders ?? [],
    defaultCapacityProviderStrategy: fromSdkStrategy(cluster.defaultCapacityProviderStrategy),
  };
}

function toExecuteCommandSettings(
  configuration: ClusterConfiguration | undefined,
): ExecuteCommandSettings | null {
  const executeCommand = configuration?.executeCommandConfiguration;
  if (!executeCommand) return null;
  const log = executeCommand.logConfiguration;
  return {
    kmsKeyId: executeCommand.kmsKeyId ?? null,
    logging: (executeCommand.logging as ExecuteCommandLoggingMode | undefined) ?? 'DEFAULT',
    cloudWatchLogGroupName: log?.cloudWatchLogGroupName ?? null,
    s3BucketName: log?.s3BucketName ?? null,
    s3KeyPrefix: log?.s3KeyPrefix ?? null,
  };
}

function toManagedStorageSettings(
  configuration: ClusterConfiguration | undefined,
): ManagedStorageSettings | null {
  const storage = configuration?.managedStorageConfiguration;
  if (!storage) return null;
  return {
    kmsKeyId: storage.kmsKeyId ?? null,
    fargateEphemeralStorageKmsKeyId: storage.fargateEphemeralStorageKmsKeyId ?? null,
  };
}

function drainingServices(cluster: Cluster): number | null {
  const statistics = cluster.statistics ?? [];
  if (statistics.length === 0) return null;
  return statistics
    .filter((statistic) => DRAINING_SERVICE_STATISTICS.has(statistic.name ?? ''))
    .reduce((total, statistic) => total + (Number(statistic.value) || 0), 0);
}

export function toClusterDetail(
  cluster: Cluster,
  capacityProviderDetails: CapacityProviderSummary[],
): ClusterDetail {
  return {
    ...toClusterSummary(cluster),
    drainingServicesCount: drainingServices(cluster),
    executeCommand: toExecuteCommandSettings(cluster.configuration),
    managedStorage: toManagedStorageSettings(cluster.configuration),
    defaultNamespace: cluster.serviceConnectDefaults?.namespace ?? null,
    capacityProviderDetails,
    tags: fromSdkTags(cluster.tags),
  };
}

/** Every cluster ARN, over all pages. Deleted (INACTIVE) clusters are not listed. */
export async function listClusterArns(context: EcsContext): Promise<string[]> {
  const arns: string[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.ecs().send(new ListClustersCommand({ nextToken }));
    arns.push(...(response.clusterArns ?? []));
    nextToken = response.nextToken;
  } while (nextToken);
  return arns;
}

/** The dashboard count. */
export async function countClusters(context: EcsContext): Promise<number> {
  return (await listClusterArns(context)).length;
}

/** Every active cluster with its counts and settings; the list page's rows. */
export async function listClusters(context: EcsContext): Promise<ClusterSummary[]> {
  const arns = await listClusterArns(context);
  const batches = await Promise.all(
    chunk(arns, DESCRIBE_CLUSTERS_LIMIT).map((clusters) =>
      context.ecs().send(new DescribeClustersCommand({ clusters, include: ['SETTINGS'] })),
    ),
  );
  return batches
    .flatMap((batch) => batch.clusters ?? [])
    .filter((cluster) => cluster.status === ACTIVE_STATUS)
    .map(toClusterSummary);
}

/**
 * One active cluster. DescribeClusters answers a MISSING failure for an unknown name, and a
 * deleted cluster stays described as INACTIVE, so both read as not found.
 */
async function describeCluster(
  context: EcsContext,
  clusterName: string,
  include: ClusterField[],
): Promise<Cluster> {
  const response = await context
    .ecs()
    .send(new DescribeClustersCommand({ clusters: [clusterName], include }));
  const cluster = response.clusters?.find((candidate) => candidate.status === ACTIVE_STATUS);
  if (!cluster) {
    throw notFound('ClusterNotFoundException', `The cluster ${clusterName} does not exist.`);
  }
  return cluster;
}

/** Events and rules name a cluster by its ARN. Throws the same 404. */
export async function getClusterArn(context: EcsContext, clusterName: string): Promise<string> {
  return (await describeCluster(context, clusterName, [])).clusterArn ?? '';
}

async function describeCapacityProviders(
  context: EcsContext,
  names: string[],
): Promise<CapacityProviderSummary[]> {
  if (names.length === 0) return [];
  const response = await context
    .ecs()
    .send(new DescribeCapacityProvidersCommand({ capacityProviders: names }));
  return names.map((name) => {
    const provider = response.capacityProviders?.find((candidate) => candidate.name === name);
    return { name, type: provider?.type ?? null, status: provider?.status ?? null };
  });
}

export async function getCluster(context: EcsContext, clusterName: string): Promise<ClusterDetail> {
  const cluster = await describeCluster(context, clusterName, [
    'SETTINGS',
    'CONFIGURATIONS',
    'STATISTICS',
    'TAGS',
  ]);
  const providers = await describeCapacityProviders(context, cluster.capacityProviders ?? []);
  const detail = toClusterDetail(cluster, providers);
  const { defaultNamespace } = detail;
  return {
    ...detail,
    defaultNamespace: defaultNamespace && (await namespaceName(context, defaultNamespace)),
  };
}

function toSdkSettings(input: ClusterSettingsInput): ClusterSetting[] {
  return [{ name: CONTAINER_INSIGHTS_SETTING, value: input.containerInsights }];
}

/** The two encryption settings have no field, so an update keeps them with their destination. */
function toSdkLogConfiguration(
  { cloudWatchLogGroupName, s3BucketName, s3KeyPrefix }: ExecuteCommandSettings,
  current: ExecuteCommandLogConfiguration | undefined,
): ExecuteCommandLogConfiguration {
  return {
    cloudWatchLogGroupName: cloudWatchLogGroupName ?? undefined,
    cloudWatchEncryptionEnabled: cloudWatchLogGroupName
      ? current?.cloudWatchEncryptionEnabled
      : undefined,
    s3BucketName: s3BucketName ?? undefined,
    s3EncryptionEnabled: s3BucketName ? current?.s3EncryptionEnabled : undefined,
    s3KeyPrefix: s3KeyPrefix ?? undefined,
  };
}

function toSdkConfiguration(
  input: ClusterSettingsInput,
  current?: ClusterConfiguration,
): ClusterConfiguration | undefined {
  const { executeCommand, managedStorage } = input;
  if (!executeCommand && !managedStorage) return undefined;
  return {
    executeCommandConfiguration: executeCommand
      ? {
          kmsKeyId: executeCommand.kmsKeyId ?? undefined,
          logging: executeCommand.logging as ExecuteCommandLogging,
          logConfiguration:
            executeCommand.logging === 'OVERRIDE'
              ? toSdkLogConfiguration(
                  executeCommand,
                  current?.executeCommandConfiguration?.logConfiguration,
                )
              : undefined,
        }
      : undefined,
    managedStorageConfiguration: managedStorage
      ? {
          kmsKeyId: managedStorage.kmsKeyId ?? undefined,
          fargateEphemeralStorageKmsKeyId:
            managedStorage.fargateEphemeralStorageKmsKeyId ?? undefined,
        }
      : undefined,
  };
}

async function isClusterActive(context: EcsContext, clusterName: string): Promise<boolean> {
  const response = await context
    .ecs()
    .send(new DescribeClustersCommand({ clusters: [clusterName] }));
  return (response.clusters ?? []).some((cluster) => cluster.status === ACTIVE_STATUS);
}

/**
 * A Fargate cluster with the FARGATE and FARGATE_SPOT capacity providers and FARGATE as the
 * default strategy. CreateCluster answers the stored cluster when the name is taken with the same
 * arguments, so a taken name is checked first and reported as a conflict.
 */
export async function createCluster(
  context: EcsContext,
  input: CreateClusterInput,
): Promise<ClusterDetail> {
  if (await isClusterActive(context, input.clusterName)) {
    throw conflict(
      'ClusterAlreadyExistsException',
      `A cluster named ${input.clusterName} already exists.`,
    );
  }
  const { defaultNamespace } = input;
  await withRollback(async (onFailure) => {
    if (defaultNamespace) await ensureNamespace(context, defaultNamespace, onFailure);
    const command = new CreateClusterCommand({
      clusterName: input.clusterName,
      settings: toSdkSettings(input),
      configuration: toSdkConfiguration(input),
      capacityProviders: FARGATE_CAPACITY_PROVIDERS,
      defaultCapacityProviderStrategy: FARGATE_DEFAULT_STRATEGY,
      serviceConnectDefaults: defaultNamespace ? { namespace: defaultNamespace } : undefined,
      tags: toOptionalSdkTags(input.tags),
    });
    try {
      await context.ecs().send(command);
    } catch (error) {
      throw explainEmulatorLimit(error);
    }
  });
  return getCluster(context, input.clusterName);
}

/** Monitoring, encryption and the default namespace; tags have their own route. */
export async function updateCluster(
  context: EcsContext,
  clusterName: string,
  input: ClusterSettingsInput,
): Promise<ClusterDetail> {
  const { configuration } = await describeCluster(context, clusterName, ['CONFIGURATIONS']);
  const { defaultNamespace } = input;
  await withRollback(async (onFailure) => {
    if (defaultNamespace) await ensureNamespace(context, defaultNamespace, onFailure);
    await context.ecs().send(
      new UpdateClusterCommand({
        cluster: clusterName,
        settings: toSdkSettings(input),
        configuration: toSdkConfiguration(input, configuration),
        // An empty name takes the default namespace away
        serviceConnectDefaults:
          defaultNamespace === undefined ? undefined : { namespace: defaultNamespace ?? '' },
      }),
    );
  });
  return getCluster(context, clusterName);
}

/** Answers 409 while the cluster still has active services or tasks. */
export async function deleteCluster(context: EcsContext, clusterName: string): Promise<void> {
  await context.ecs().send(new DeleteClusterCommand({ cluster: clusterName }));
}

export async function setClusterTags(
  context: EcsContext,
  clusterName: string,
  tags: TagMap,
): Promise<void> {
  const cluster = await describeCluster(context, clusterName, []);
  await replaceTags(context, cluster.clusterArn ?? '', tags);
}
