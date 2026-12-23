import type {
  CapacityProviderStrategyItem,
  ComputeInput,
  NetworkSettings,
  TaskDefinitionRevision,
} from './clusters-types';

/** The fields Create service and Run task share: compute, task definition and networking. */

export type ComputeMode = 'strategy' | 'launchType';

export interface StrategyRowDraft {
  capacityProvider: string;
  base: string;
  weight: string;
}

export interface ComputeValues {
  mode: ComputeMode;
  strategy: StrategyRowDraft[];
  platformVersion: string;
}

export interface NetworkValues {
  vpcId: string | null;
  /** null until the VPC's subnets load; then every subnet is chosen, as the console does. */
  subnetIds: string[] | null;
  /** null until the VPC's groups load; then its default group is chosen. */
  securityGroupIds: string[] | null;
  assignPublicIp: boolean;
}

/** Follows the newest revision at each run, where the form allows it. */
export const ALWAYS_LATEST = 'latest';

export interface TaskDefinitionChoice {
  family: string | null;
  /** null until a revision is chosen. */
  revision: number | typeof ALWAYS_LATEST | null;
}

export const LATEST_PLATFORM_VERSION = 'LATEST';
export const PLATFORM_VERSIONS = [LATEST_PLATFORM_VERSION, '1.4.0'];
const FARGATE = 'FARGATE';
const DEFAULT_STRATEGY_ROW: StrategyRowDraft = {
  capacityProvider: FARGATE,
  base: '0',
  weight: '1',
};
const ACTIVE_STATUS = 'ACTIVE';
const WHOLE_NUMBER = /^\d+$/;
const MAX_WEIGHT = 1000;
const MAX_BASE = 100_000;
const AWSVPC_NETWORK_MODE = 'awsvpc';

export const DEFAULT_NETWORK: NetworkValues = {
  vpcId: null,
  subnetIds: null,
  securityGroupIds: null,
  assignPublicIp: true,
};

/** The cluster's default strategy, or FARGATE alone when it has none. */
export function defaultCompute(strategy: readonly CapacityProviderStrategyItem[]): ComputeValues {
  const rows = strategy.map((item) => ({
    capacityProvider: item.capacityProvider,
    base: String(item.base),
    weight: String(item.weight),
  }));
  return {
    mode: 'strategy',
    strategy: rows.length > 0 ? rows : [DEFAULT_STRATEGY_ROW],
    platformVersion: LATEST_PLATFORM_VERSION,
  };
}

/** The errors of the strategy rows, by row, and one for the strategy as a whole. */
export interface StrategyErrors {
  rows: Array<{ capacityProvider?: string; base?: string; weight?: string }>;
  strategy: string | null;
}

function numberError(value: string, max: number): string | undefined {
  if (!WHOLE_NUMBER.test(value.trim())) return 'Enter a whole number.';
  return Number(value) > max ? `Enter a number up to ${max}.` : undefined;
}

export function validateCompute(values: ComputeValues): StrategyErrors {
  if (values.mode === 'launchType') return { rows: [], strategy: null };
  const rows = values.strategy.map((row, index) => {
    const isRepeated = values.strategy
      .slice(0, index)
      .some((other) => other.capacityProvider === row.capacityProvider);
    return {
      capacityProvider: !row.capacityProvider
        ? 'Choose a capacity provider.'
        : isRepeated
          ? 'Each capacity provider can be used once.'
          : undefined,
      base: numberError(row.base, MAX_BASE),
      weight: numberError(row.weight, MAX_WEIGHT),
    };
  });
  let strategy: string | null = null;
  if (values.strategy.length === 0) strategy = 'Add a capacity provider.';
  else if (values.strategy.every((row) => Number(row.weight) === 0)) {
    strategy = 'At least one capacity provider needs a weight above 0.';
  } else if (values.strategy.filter((row) => Number(row.base) > 0).length > 1) {
    strategy = 'Only one capacity provider can have a base above 0.';
  }
  return { rows, strategy };
}

export function hasComputeErrors(errors: StrategyErrors): boolean {
  return (
    errors.strategy !== null ||
    errors.rows.some((row) => row.capacityProvider || row.base || row.weight)
  );
}

export function toComputeInput(values: ComputeValues): ComputeInput {
  const platformVersion = values.platformVersion || undefined;
  if (values.mode === 'launchType') return { launchType: FARGATE, platformVersion };
  return {
    capacityProviderStrategy: values.strategy.map((row) => ({
      capacityProvider: row.capacityProvider,
      base: Number(row.base),
      weight: Number(row.weight),
    })),
    platformVersion,
  };
}

export function needsNetwork(networkMode: string | undefined): boolean {
  return networkMode === AWSVPC_NETWORK_MODE;
}

export function validateNetwork(values: NetworkValues): string | null {
  return (values.subnetIds ?? []).length > 0 ? null : 'Choose at least one subnet.';
}

export function toNetworkInput(values: NetworkValues): NetworkSettings {
  return {
    subnets: values.subnetIds ?? [],
    securityGroups: values.securityGroupIds ?? [],
    assignPublicIp: values.assignPublicIp,
  };
}

/** "<family>:<revision>" or "<family>" (its latest active revision) from ?taskDefinition=. */
export function parseTaskDefinitionParam(value: string | null): TaskDefinitionChoice {
  if (!value) return { family: null, revision: null };
  const match = value.match(/^(.+):(\d+)$/);
  if (match?.[1] && match[2]) return { family: match[1], revision: Number(match[2]) };
  return { family: value, revision: null };
}

/** Active revisions, newest first. */
export function activeRevisions(revisions: readonly TaskDefinitionRevision[]): number[] {
  return revisions
    .filter((revision) => revision.status === ACTIVE_STATUS)
    .map((revision) => revision.revision)
    .sort((first, second) => second - first);
}

/** "family:revision", or the family alone for its latest revision; null while one is missing. */
export function taskDefinitionValue({ family, revision }: TaskDefinitionChoice): string | null {
  if (!family || revision === null) return null;
  return revision === ALWAYS_LATEST ? family : `${family}:${revision}`;
}
