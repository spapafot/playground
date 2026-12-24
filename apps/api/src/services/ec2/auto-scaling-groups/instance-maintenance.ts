import type { AutoScalingGroup, InstanceMaintenancePolicy } from '@aws-sdk/client-auto-scaling';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';

/** What UpdateAutoScalingGroup takes for both percentages to remove a policy. */
const NO_PERCENTAGE = -1;

/** How far below and above its desired capacity a group may go while it replaces instances. */
export interface InstanceMaintenancePolicySummary {
  minHealthyPercentage: number;
  maxHealthyPercentage: number;
}

/** The two percentages count together, so a change names the policy that it was made from. */
export interface InstanceMaintenancePolicyChange {
  /** null removes the policy. */
  policy: InstanceMaintenancePolicySummary | null;
  /** What the dialog showed when it opened. */
  loaded: InstanceMaintenancePolicySummary | null;
}

/** After a policy was removed, the emulator answers -1 for both percentages. */
export function toInstanceMaintenancePolicy(
  policy: InstanceMaintenancePolicy | undefined,
): InstanceMaintenancePolicySummary | null {
  const { MinHealthyPercentage: min = NO_PERCENTAGE, MaxHealthyPercentage: max = NO_PERCENTAGE } =
    policy ?? {};
  if (min === NO_PERCENTAGE || max === NO_PERCENTAGE) return null;
  return { minHealthyPercentage: min, maxHealthyPercentage: max };
}

export function toInstanceMaintenancePolicyInput(
  policy: InstanceMaintenancePolicySummary | null,
): InstanceMaintenancePolicy {
  return {
    MinHealthyPercentage: policy?.minHealthyPercentage ?? NO_PERCENTAGE,
    MaxHealthyPercentage: policy?.maxHealthyPercentage ?? NO_PERCENTAGE,
  };
}

function isSamePolicy(
  first: InstanceMaintenancePolicySummary | null,
  second: InstanceMaintenancePolicySummary | null,
): boolean {
  return (
    first?.minHealthyPercentage === second?.minHealthyPercentage &&
    first?.maxHealthyPercentage === second?.maxHealthyPercentage
  );
}

/** Refuses a change that would undo another one made since the dialog opened. */
export function assertMaintenancePolicyUnchanged(
  group: AutoScalingGroup,
  { loaded }: InstanceMaintenancePolicyChange,
): void {
  if (isSamePolicy(toInstanceMaintenancePolicy(group.InstanceMaintenancePolicy), loaded)) return;
  throw changedSinceOpenedError(
    `The instance maintenance policy of ${group.AutoScalingGroupName ?? 'the group'}`,
  );
}
