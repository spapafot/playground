import {
  type HealthyPercentageErrors,
  parseWholeNumber,
  validateHealthyPercentages,
} from './asg-forms';
import type { InstanceMaintenancePolicy } from './auto-scaling-groups-types';

export type MaintenanceBehavior =
  'none' | 'launch-before-terminating' | 'terminate-and-launch' | 'custom';

/** The policy of a form. Every behavior keeps what was typed for another one. */
export interface MaintenanceDraft {
  behavior: MaintenanceBehavior;
  minHealthy: string;
  maxHealthy: string;
}

const FULL_PERCENTAGE = '100';
const DEFAULT_MIN_HEALTHY = '90';
const DEFAULT_MAX_HEALTHY = '110';

export const MAINTENANCE_BEHAVIORS: ReadonlyArray<{
  value: MaintenanceBehavior;
  label: string;
  description: string;
}> = [
  {
    value: 'none',
    label: 'No instance maintenance policy',
    description:
      'When the group rebalances, new instances launch first. In every other case, instances launch and terminate at the same time.',
  },
  {
    value: 'launch-before-terminating',
    label: 'Launch before terminating',
    description:
      'A new instance must be provisioned before an existing one is terminated. Favors availability over cost savings.',
  },
  {
    value: 'terminate-and-launch',
    label: 'Terminate and launch',
    description:
      'New instances are provisioned while the existing ones are terminated. Favors cost savings over availability.',
  },
  {
    value: 'custom',
    label: 'Custom policy',
    description: 'Set how far the group may go below and above its desired capacity.',
  },
];

/** The API stores percentages only, so the behavior is told from them. */
export function maintenanceBehaviorOf(
  policy: InstanceMaintenancePolicy | null,
): MaintenanceBehavior {
  if (!policy) return 'none';
  if (String(policy.minHealthyPercentage) === FULL_PERCENTAGE) return 'launch-before-terminating';
  if (String(policy.maxHealthyPercentage) === FULL_PERCENTAGE) return 'terminate-and-launch';
  return 'custom';
}

export function maintenanceBehaviorLabel(behavior: MaintenanceBehavior): string {
  return MAINTENANCE_BEHAVIORS.find(({ value }) => value === behavior)?.label ?? behavior;
}

export function toMaintenanceDraft(policy: InstanceMaintenancePolicy | null): MaintenanceDraft {
  const behavior = maintenanceBehaviorOf(policy);
  // The percentage that the behavior fixes says nothing about the other behaviors
  const hasOwnMin = behavior === 'terminate-and-launch' || behavior === 'custom';
  const hasOwnMax = behavior === 'launch-before-terminating' || behavior === 'custom';
  return {
    behavior,
    minHealthy: policy && hasOwnMin ? String(policy.minHealthyPercentage) : DEFAULT_MIN_HEALTHY,
    maxHealthy: policy && hasOwnMax ? String(policy.maxHealthyPercentage) : DEFAULT_MAX_HEALTHY,
  };
}

/** What the two fields show: a behavior fixes the percentage that makes it what it is. */
export function shownPercentages(draft: MaintenanceDraft) {
  const isMinFixed = draft.behavior === 'launch-before-terminating';
  const isMaxFixed = draft.behavior === 'terminate-and-launch';
  return {
    isMinFixed,
    isMaxFixed,
    minHealthy: isMinFixed ? FULL_PERCENTAGE : draft.minHealthy,
    maxHealthy: isMaxFixed ? FULL_PERCENTAGE : draft.maxHealthy,
  };
}

export function validateMaintenance(draft: MaintenanceDraft): HealthyPercentageErrors {
  if (draft.behavior === 'none') return {};
  const { minHealthy, maxHealthy } = shownPercentages(draft);
  return validateHealthyPercentages(minHealthy, maxHealthy);
}

/** Call after validateMaintenance found no errors. */
export function toMaintenancePolicy(draft: MaintenanceDraft): InstanceMaintenancePolicy | null {
  if (draft.behavior === 'none') return null;
  const { minHealthy, maxHealthy } = shownPercentages(draft);
  return {
    minHealthyPercentage: parseWholeNumber(minHealthy) ?? 0,
    maxHealthyPercentage: parseWholeNumber(maxHealthy) ?? 0,
  };
}

export function isSameMaintenancePolicy(
  first: InstanceMaintenancePolicy | null,
  second: InstanceMaintenancePolicy | null,
): boolean {
  return (
    first?.minHealthyPercentage === second?.minHealthyPercentage &&
    first?.maxHealthyPercentage === second?.maxHealthyPercentage
  );
}
