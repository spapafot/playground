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
  type RegistryScanningConfiguration,
  type RegistryScanningRule,
  type ReplicationRule as SdkReplicationRule,
  type ScanFrequency,
} from '@aws-sdk/client-ecr';
import { withPlainErrors } from '../error-cause.js';
import { assertLoadedPolicy, assertLoadedState } from '../../shared/loaded-state.js';

const REGISTRY_POLICY_NOT_FOUND = 'RegistryPolicyNotFoundException';

export interface RegistryScanning {
  scanType: 'BASIC' | 'ENHANCED';
  /** Repositories that are scanned again as new vulnerabilities become known; ENHANCED only. */
  continuousScanFilters: string[];
  scanOnPushFilters: string[];
  /**
   * Repositories that are scanned by hand although another filter matches them; BASIC only.
   * Playground reads and keeps these filters, and does not change them.
   */
  manualScanFilters: string[];
}

export type RegistryScanningInput = Omit<RegistryScanning, 'manualScanFilters'>;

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

function toRegistryScanning(
  configuration: RegistryScanningConfiguration | undefined,
): RegistryScanning {
  const rules = configuration?.rules ?? [];
  return {
    scanType: configuration?.scanType ?? 'BASIC',
    continuousScanFilters: filtersOf(rules, 'CONTINUOUS_SCAN'),
    scanOnPushFilters: filtersOf(rules, 'SCAN_ON_PUSH'),
    manualScanFilters: filtersOf(rules, 'MANUAL'),
  };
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

  async function requireUnchangedPolicy(loadedPolicy: string | null): Promise<void> {
    assertLoadedPolicy('The registry policy', loadedPolicy, await getRegistryPolicy());
  }

  async function setRegistryPolicy(policyText: string, loadedPolicy: string | null): Promise<void> {
    await requireUnchangedPolicy(loadedPolicy);
    await withPlainErrors(getClient().send(new PutRegistryPolicyCommand({ policyText })));
  }

  async function deleteRegistryPolicy(loadedPolicy: string | null): Promise<void> {
    await requireUnchangedPolicy(loadedPolicy);
    await getClient().send(new DeleteRegistryPolicyCommand({}));
  }

  async function readScanningConfiguration(): Promise<RegistryScanningConfiguration | undefined> {
    const response = await getClient().send(new GetRegistryScanningConfigurationCommand({}));
    return response.scanningConfiguration;
  }

  async function getScanning(): Promise<RegistryScanning> {
    return toRegistryScanning(await readScanningConfiguration());
  }

  /** A repository that no rule matches is scanned by hand (BASIC) or not at all (ENHANCED). */
  async function setScanning(
    scanning: RegistryScanningInput,
    loaded: RegistryScanning,
  ): Promise<void> {
    const current = await readScanningConfiguration();
    assertLoadedState('The scanning configuration', loaded, toRegistryScanning(current));
    // ECR refuses these rules for enhanced scanning
    const manualRules =
      scanning.scanType === 'BASIC'
        ? (current?.rules ?? []).filter(({ scanFrequency }) => scanFrequency === 'MANUAL')
        : [];
    await getClient().send(
      new PutRegistryScanningConfigurationCommand({
        scanType: scanning.scanType,
        rules: [
          ...manualRules,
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
  async function setReplication(
    rules: ReplicationRule[],
    loadedRules: ReplicationRule[],
  ): Promise<void> {
    assertLoadedState('The replication rules', loadedRules, (await getReplication()).rules);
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
