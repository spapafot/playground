import { describeObjectFilter, isEmptyFilter } from '../../filters/object-filter';
import { formatStorageClass } from '../../s3-format';
import type { LifecycleFilter, LifecycleRuleInput } from '../management-types';
import { formatObjectSize } from './object-size';

export interface TimelineEntry {
  day: number;
  text: string;
}

/** One line per condition of the filter, sizes included. */
export function describeLifecycleFilter(filter: LifecycleFilter): string[] {
  const sizes = [
    ...(filter.minObjectSize === null
      ? []
      : [`Larger than ${formatObjectSize(filter.minObjectSize)}`]),
    ...(filter.maxObjectSize === null
      ? []
      : [`Smaller than ${formatObjectSize(filter.maxObjectSize)}`]),
  ];
  if (sizes.length > 0 && isEmptyFilter(filter)) return sizes;
  return [...describeObjectFilter(filter), ...sizes];
}

/** "Transition to Standard-IA, then Glacier Deep Archive, then expire", as in the rules table. */
function joinActions(storageClasses: string[], lastAction: string | null): string | null {
  const steps = [...storageClasses.map(formatStorageClass), ...(lastAction ? [lastAction] : [])];
  if (steps.length === 0) return null;
  const sentence = steps.join(', then ');
  return storageClasses.length > 0
    ? `Transition to ${sentence}`
    : `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}`;
}

export function describeCurrentActions(rule: LifecycleRuleInput): string | null {
  return joinActions(
    rule.transitions.map(({ storageClass }) => storageClass),
    rule.expirationDays === null ? null : 'expire',
  );
}

export function describeNoncurrentActions(rule: LifecycleRuleInput): string | null {
  return joinActions(
    rule.noncurrentTransitions.map(({ storageClass }) => storageClass),
    rule.noncurrentExpiration ? 'permanently delete' : null,
  );
}

function describeNewerVersions(newerVersions: number | null): string {
  if (newerVersions === null) return 'All noncurrent versions';
  return `${newerVersions} newest noncurrent versions are retained. All other noncurrent versions`;
}

function sortByDay(entries: TimelineEntry[]): TimelineEntry[] {
  return [...entries].sort((first, second) => first.day - second.day);
}

/** The left column of "Review transition and expiration actions". */
export function getCurrentVersionTimeline(rule: LifecycleRuleInput): TimelineEntry[] {
  return sortByDay([
    { day: 0, text: 'Objects uploaded' },
    ...rule.transitions.map(({ days, storageClass }) => ({
      day: days,
      text: `Objects move to ${formatStorageClass(storageClass)}`,
    })),
    ...(rule.expirationDays === null ? [] : [{ day: rule.expirationDays, text: 'Objects expire' }]),
  ]);
}

/** The right column. Days count from when a version stopped being the current one. */
export function getNoncurrentVersionTimeline(rule: LifecycleRuleInput): TimelineEntry[] {
  const { noncurrentExpiration } = rule;
  return sortByDay([
    { day: 0, text: 'Objects become noncurrent' },
    ...rule.noncurrentTransitions.map(({ days, storageClass, newerVersions }) => ({
      day: days,
      text: `${describeNewerVersions(newerVersions)} move to ${formatStorageClass(storageClass)}`,
    })),
    ...(noncurrentExpiration
      ? [
          {
            day: noncurrentExpiration.days,
            text: `${describeNewerVersions(noncurrentExpiration.newerVersions)} are permanently deleted`,
          },
        ]
      : []),
  ]);
}
