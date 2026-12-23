import StatusIndicator from '@cloudscape-design/components/status-indicator';

import type { RecycleBinResourceType } from '../ec2-paths';
import { formatStateLabel, MISSING_VALUE } from '../ec2-format';
import type { RetentionRule } from './recycle-bin-api';

interface ResourceTypeLabels {
  /** The option of the resource type select. */
  option: string;
  singular: string;
  plural: string;
  /** Volumes can be kept for a week, snapshots and AMIs for a year. */
  maxRetentionDays: number;
}

export const RESOURCE_TYPES: Record<RecycleBinResourceType, ResourceTypeLabels> = {
  EBS_SNAPSHOT: {
    option: 'EBS snapshots',
    singular: 'snapshot',
    plural: 'snapshots',
    maxRetentionDays: 365,
  },
  EC2_IMAGE: { option: 'EBS-backed AMIs', singular: 'AMI', plural: 'AMIs', maxRetentionDays: 365 },
  EBS_VOLUME: { option: 'EBS volumes', singular: 'volume', plural: 'volumes', maxRetentionDays: 7 },
};

export const RESOURCE_TYPE_OPTIONS = Object.entries(RESOURCE_TYPES).map(([value, labels]) => ({
  value,
  label: labels.option,
}));

export function isRecycleBinResourceType(
  value: string | null | undefined,
): value is RecycleBinResourceType {
  return value != null && value in RESOURCE_TYPES;
}

export function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function formatDays(days: number | null): string {
  return days === null ? MISSING_VALUE : countOf(days, 'day');
}

/** Whether the rule covers a whole resource type; only such a rule can be locked. */
export function coversEveryResource(rule: RetentionRule): boolean {
  return rule.resourceTags.length === 0;
}

export function appliesToLabel(rule: RetentionRule): string {
  const { plural, option } = RESOURCE_TYPES[rule.resourceType];
  if (!coversEveryResource(rule))
    return `${option} with ${countOf(rule.resourceTags.length, 'tag')}`;
  return rule.excludeResourceTags.length === 0
    ? `All ${plural}`
    : `All ${plural} but those with ${countOf(rule.excludeResourceTags.length, 'tag')}`;
}

/** Rules do not need a name. */
export function ruleName(rule: RetentionRule): string {
  return rule.name ?? rule.ruleId;
}

export function RuleStatus({ rule }: { rule: RetentionRule }) {
  if (rule.status === 'available') return <StatusIndicator>Available</StatusIndicator>;
  if (rule.status === 'pending') {
    return <StatusIndicator type="in-progress">Pending</StatusIndicator>;
  }
  return <>{formatStateLabel(rule.status)}</>;
}

export function lockStateLabel(rule: RetentionRule): string {
  if (rule.lockState === 'locked') return 'Locked';
  return rule.lockState === 'pending_unlock' ? 'Unlocking' : 'Unlocked';
}
