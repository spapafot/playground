import {
  DeleteRegistryPolicyCommand,
  DescribeImageReplicationStatusCommand,
  DescribeRegistryCommand,
  type ECRClient,
  GetRegistryPolicyCommand,
  GetRegistryScanningConfigurationCommand,
  PutRegistryPolicyCommand,
  PutRegistryScanningConfigurationCommand,
  PutReplicationConfigurationCommand,
  type RegistryScanningRule,
  type ReplicationRule as SdkReplicationRule,
  type ScanFrequency,
} from '@aws-sdk/client-ecr';

const REGISTRY_POLICY_NOT_FOUND = 'RegistryPolicyNotFoundException';

export interface RegistryScanning {
  scanType: 'BASIC' | 'ENHANCED';
  /** Repositories that are scanned again as new vulnerabilities become known; ENHANCED only. */
  continuousScanFilters: string[];
  scanOnPushFilters: string[];
}

export interface ReplicationDestination {
  region: string;
  registryId: string;
}

export interface ReplicationRule {
  destinations: ReplicationDestination[];
  /** Repository name prefixes; empty for every repository. */
  prefixFilters: string[];
}

export interface Replication {
  /** This registry: the account whose own Region is no destination. */
  registryId: string;
  rules: ReplicationRule[];
}

export interface ReplicationStatus extends ReplicationDestination {
  /** IN_PROGRESS, COMPLETE or FAILED. */
  status: string;
  failureCode: string | null;
}

function filtersOf(rules: readonly RegistryScanningRule[], frequency: ScanFrequency): string[] {
  return rules
    .filter(({ scanFrequency }) => scanFrequency === frequency)
    .flatMap(({ repositoryFilters }) =>
      (repositoryFilters ?? []).map(({ filter }) => filter ?? ''),
    );
}

function toScanningRules(filters: readonly string[], scanFrequency: ScanFrequency) {
  if (filters.length === 0) return [];
  return [
    {
      scanFrequency,
      repositoryFilters: filters.map((filter) => ({ filter, filterType: 'WILDCARD' as const })),
    },
  ];
}

function toReplicationRule(rule: SdkReplicationRule): ReplicationRule {
  return {
    destinations: (rule.destinations ?? []).map(({ region, registryId }) => ({
      region: region ?? '',
      registryId: registryId ?? '',
    })),
    prefixFilters: (rule.repositoryFilters ?? []).map(({ filter }) => filter ?? ''),
  };
}

/** The settings of the whole private registry, on the console's Features & Settings page. */
export function createRegistrySettingsService(getClient: () => ECRClient) {
  async function getRegistryPolicy(): Promise<string | null> {
    try {
      return (await getClient().send(new GetRegistryPolicyCommand({}))).policyText ?? null;
    } catch (error) {
      if (error instanceof Error && error.name === REGISTRY_POLICY_NOT_FOUND) return null;
      throw error;
    }
  }

  async function setRegistryPolicy(policyText: string): Promise<void> {
    await getClient().send(new PutRegistryPolicyCommand({ policyText }));
  }

  async function deleteRegistryPolicy(): Promise<void> {
    await getClient().send(new DeleteRegistryPolicyCommand({}));
  }

  async function getScanning(): Promise<RegistryScanning> {
    const { scanningConfiguration } = await getClient().send(
      new GetRegistryScanningConfigurationCommand({}),
    );
    const rules = scanningConfiguration?.rules ?? [];
    return {
      scanType: scanningConfiguration?.scanType ?? 'BASIC',
      continuousScanFilters: filtersOf(rules, 'CONTINUOUS_SCAN'),
      scanOnPushFilters: filtersOf(rules, 'SCAN_ON_PUSH'),
    };
  }

  /** A repository that no rule matches is scanned by hand (BASIC) or not at all (ENHANCED). */
  async function setScanning(scanning: RegistryScanning): Promise<void> {
    await getClient().send(
      new PutRegistryScanningConfigurationCommand({
        scanType: scanning.scanType,
        rules: [
          ...toScanningRules(scanning.continuousScanFilters, 'CONTINUOUS_SCAN'),
          ...toScanningRules(scanning.scanOnPushFilters, 'SCAN_ON_PUSH'),
        ],
      }),
    );
  }

  async function getReplication(): Promise<Replication> {
    const { registryId, replicationConfiguration } = await getClient().send(
      new DescribeRegistryCommand({}),
    );
    return {
      registryId: registryId ?? '',
      rules: (replicationConfiguration?.rules ?? []).map(toReplicationRule),
    };
  }

  /** ECR keeps one list of rules, which this replaces. */
  async function setReplication(rules: ReplicationRule[]): Promise<void> {
    await getClient().send(
      new PutReplicationConfigurationCommand({
        replicationConfiguration: {
          rules: rules.map(({ destinations, prefixFilters }) => ({
            destinations,
            repositoryFilters:
              prefixFilters.length > 0
                ? prefixFilters.map((filter) => ({ filter, filterType: 'PREFIX_MATCH' as const }))
                : undefined,
          })),
        },
      }),
    );
  }

  /** Where an image was copied to, one entry per destination of the rules it matched. */
  async function getReplicationStatuses(
    repositoryName: string,
    imageDigest: string,
  ): Promise<ReplicationStatus[]> {
    const { replicationStatuses = [] } = await getClient().send(
      new DescribeImageReplicationStatusCommand({ repositoryName, imageId: { imageDigest } }),
    );
    return replicationStatuses.map(({ region, registryId, status, failureCode }) => ({
      region: region ?? '',
      registryId: registryId ?? '',
      status: status ?? '',
      failureCode: failureCode ?? null,
    }));
  }

  return {
    getRegistryPolicy,
    setRegistryPolicy,
    deleteRegistryPolicy,
    getScanning,
    setScanning,
    getReplication,
    setReplication,
    getReplicationStatuses,
  };
}

export type RegistrySettingsService = ReturnType<typeof createRegistrySettingsService>;
