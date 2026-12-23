import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { DEFAULT_REGION } from '../../../config';
import { regionName, REPLICA_REGION_OPTIONS } from '../../secretsmanager/replica-regions';
import {
  filtersOf,
  toFilterList,
  validateDraft,
  validatePrefixFilter,
  type FilterList,
  type FilterRules,
} from './filter-list';
import type { ReplicationDestination, ReplicationRule } from './registry-queries';

export const MAX_REPLICATION_RULES = 10;
export const MAX_DESTINATIONS = 25;
const MAX_PREFIX_FILTERS = 100;
const ACCOUNT_ID_PATTERN = /^\d{12}$/;

export const PREFIX_FILTER_RULES: FilterRules = {
  maxFilters: MAX_PREFIX_FILTERS,
  validateFilter: validatePrefixFilter,
};

/** The emulator's own Region is a destination only in another account. */
export const DESTINATION_REGION_OPTIONS = [
  { code: DEFAULT_REGION, name: regionName(DEFAULT_REGION) },
  ...REPLICA_REGION_OPTIONS,
].map(({ code, name }) => ({ value: code, label: name, description: code }));

export interface ReplicationRuleValues {
  destinations: ReplicationDestination[];
  prefixes: FilterList;
}

export interface DestinationErrors {
  region: string | null;
  registryId: string | null;
}

export function toRuleValues(
  rule: ReplicationRule | null,
  ownRegistryId: string,
): ReplicationRuleValues {
  return {
    destinations: rule ? rule.destinations : [{ region: '', registryId: ownRegistryId }],
    prefixes: toFilterList(rule?.prefixFilters ?? []),
  };
}

export function toReplicationRule({
  destinations,
  prefixes,
}: ReplicationRuleValues): ReplicationRule {
  return {
    destinations: destinations.map(({ region, registryId }) => ({
      region,
      registryId: registryId.trim(),
    })),
    prefixFilters: filtersOf(prefixes),
  };
}

/**
 * Where a rule is in the list, or -1. ECR gives rules no name, so a rule is known by its content;
 * of two equal rules, the one at its old place is meant.
 */
export function findRule(
  rules: readonly ReplicationRule[],
  rule: ReplicationRule,
  oldIndex: number,
): number {
  const content = JSON.stringify(rule);
  if (JSON.stringify(rules[oldIndex]) === content) return oldIndex;
  return rules.findIndex((candidate) => JSON.stringify(candidate) === content);
}

function isSameDestination(first: ReplicationDestination, second: ReplicationDestination): boolean {
  return first.region === second.region && first.registryId.trim() === second.registryId.trim();
}

/** One entry per destination, in their order. */
export function validateDestinations(
  destinations: readonly ReplicationDestination[],
  ownRegistryId: string,
): DestinationErrors[] {
  return destinations.map((destination, index) => {
    if (!destination.region) return { region: 'Choose a Region.', registryId: null };
    if (!ACCOUNT_ID_PATTERN.test(destination.registryId.trim())) {
      return { region: null, registryId: 'Enter a 12-digit account ID.' };
    }
    if (isSameDestination(destination, { region: DEFAULT_REGION, registryId: ownRegistryId })) {
      return {
        region: 'This is the source registry. Choose another Region or another account.',
        registryId: null,
      };
    }
    const isRepeated = destinations
      .slice(0, index)
      .some((other) => isSameDestination(other, destination));
    return {
      region: isRepeated ? 'This destination is already in the rule.' : null,
      registryId: null,
    };
  });
}

export function isRuleValid(values: ReplicationRuleValues, ownRegistryId: string): boolean {
  return (
    validateDraft(values.prefixes, PREFIX_FILTER_RULES) === null &&
    validateDestinations(values.destinations, ownRegistryId).every(
      ({ region, registryId }) => region === null && registryId === null,
    )
  );
}

/** "Europe (Ireland) eu-west-1", with the account when it is another one. */
export function formatDestination(
  { region, registryId }: ReplicationDestination,
  ownRegistryId: string,
): string {
  const regionText = `${regionName(region)} ${region}`;
  return registryId === ownRegistryId ? regionText : `${regionText}, account ${registryId}`;
}

const REPLICATION_STATUSES: Record<string, { type: StatusIndicatorProps.Type; label: string }> = {
  COMPLETE: { type: 'success', label: 'Complete' },
  IN_PROGRESS: { type: 'in-progress', label: 'In progress' },
  FAILED: { type: 'error', label: 'Failed' },
};

export function replicationStatusLabel(status: string): {
  type: StatusIndicatorProps.Type;
  label: string;
} {
  return REPLICATION_STATUSES[status] ?? { type: 'info', label: status };
}
