import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import { rdsPaths } from '../rds-paths';
import type { AccountRecommendation, SubscriptionSourceType } from './operations-types';

interface SourceTypeNames {
  /** The form's option and the lists' "Type" value, for example "Instances". */
  label: string;
  /** In "All instances" and "Select specific instances". */
  noun: string;
  /** In "Select at least one instance." */
  singular: string;
}

const SOURCE_TYPE_NAMES: Record<SubscriptionSourceType, SourceTypeNames> = {
  'db-instance': { label: 'Instances', noun: 'instances', singular: 'instance' },
  'db-cluster': { label: 'Clusters', noun: 'clusters', singular: 'cluster' },
  'db-snapshot': { label: 'Snapshots', noun: 'snapshots', singular: 'snapshot' },
  'db-cluster-snapshot': {
    label: 'Cluster snapshots',
    noun: 'cluster snapshots',
    singular: 'cluster snapshot',
  },
  'db-parameter-group': {
    label: 'Parameter groups',
    noun: 'parameter groups',
    singular: 'parameter group',
  },
  'db-proxy': { label: 'Proxies', noun: 'proxies', singular: 'proxy' },
  'zero-etl': {
    label: 'Zero-ETL integrations',
    noun: 'zero-ETL integrations',
    singular: 'zero-ETL integration',
  },
};

// Source types events can name that the subscription form does not offer
const OTHER_SOURCE_TYPE_LABELS: Record<string, string> = {
  'db-security-group': 'Security groups',
  'custom-engine-version': 'Custom engine versions',
  'blue-green-deployment': 'Blue/Green deployments',
  'db-shard-group': 'Shard groups',
};

export function sourceTypeNames(sourceType: SubscriptionSourceType): SourceTypeNames {
  return SOURCE_TYPE_NAMES[sourceType];
}

export function isSubscriptionSourceType(value: string | null): value is SubscriptionSourceType {
  return value !== null && value in SOURCE_TYPE_NAMES;
}

/** "Instances" for db-instance; the API value for a type Playground has no name for. */
export function formatSourceType(sourceType: string | null): string {
  if (sourceType === null) return EMPTY_VALUE;
  if (isSubscriptionSourceType(sourceType)) return SOURCE_TYPE_NAMES[sourceType].label;
  return OTHER_SOURCE_TYPE_LABELS[sourceType] ?? sourceType;
}

/** The Playground page of an event source, or null for a type without one. */
export function sourcePath(sourceType: string | null, sourceId: string): string | null {
  switch (sourceType) {
    case 'db-instance':
      return rdsPaths.instance(sourceId);
    case 'db-cluster':
      return rdsPaths.cluster(sourceId);
    case 'db-snapshot':
      return rdsPaths.snapshot('instance', sourceId);
    case 'db-cluster-snapshot':
      return rdsPaths.snapshot('cluster', sourceId);
    case 'db-parameter-group':
      return rdsPaths.parameterGroup('instance', sourceId);
    case 'db-proxy':
      return rdsPaths.proxy(sourceId);
    default:
      return null;
  }
}

export function formatYesNo(value: boolean): string {
  return value ? 'Yes' : 'No';
}

/** "Reliability" for reliability, "Operational excellence" for operational excellence. */
export function capitalize(value: string | null): string {
  if (!value) return EMPTY_VALUE;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const SEVERITY_ORDER = ['high', 'medium', 'low', 'informational'];

/** The console sorts severity ascending from High to Informational. */
export function severityRank(severity: string | null): number {
  const index = SEVERITY_ORDER.indexOf(severity ?? '');
  return index < 0 ? SEVERITY_ORDER.length : index;
}

export function compareSeverity(left: AccountRecommendation, right: AccountRecommendation): number {
  return severityRank(left.severity) - severityRank(right.severity);
}

export function severityIndicatorType(severity: string | null): StatusIndicatorProps.Type {
  if (severity === 'high') return 'error';
  if (severity === 'medium') return 'warning';
  return 'info';
}

/** The recommendation statuses of the Status filter, in its order; "all" keeps every one. */
export const RECOMMENDATION_STATUSES = ['active', 'pending', 'resolved', 'dismissed'] as const;
export type RecommendationStatusFilter = (typeof RECOMMENDATION_STATUSES)[number] | 'all';

export function formatCount(value: number | null): string {
  return value === null ? EMPTY_VALUE : String(value);
}

export function toStatusFilter(value: string | undefined): RecommendationStatusFilter {
  return RECOMMENDATION_STATUSES.find((status) => status === value) ?? 'all';
}

/**
 * "Expiry: May 24, 2061", as the create form's certificate authority options read. Local time,
 * like the certificate authorities table, so the two never show different days.
 */
export function formatExpiry(validTill: string | null): string | undefined {
  if (!validTill) return undefined;
  const date = new Date(validTill).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  return `Expiry: ${date}`;
}
