import type {
  GroupSizeChanges,
  GroupSizeInput,
  TargetGroupOption,
  TargetTrackingMetricType,
  TargetTrackingPolicyChanges,
  TargetTrackingPolicyInput,
} from './auto-scaling-groups-types';

const WHOLE_NUMBER_PATTERN = /^\d+$/;
const MAX_POLICY_NAME_LENGTH = 255;
const APPLICATION_LOAD_BALANCER_TYPE = 'application';
export const ALB_REQUEST_COUNT_METRIC: TargetTrackingMetricType = 'ALBRequestCountPerTarget';
export const DEFAULT_POLICY_NAME = 'Target Tracking Policy';
const DEFAULT_TARGET_VALUE = '50';
const DEFAULT_INSTANCE_WARMUP_SECONDS = '300';

const FULL_PERCENTAGE = 100;
const MAX_HEALTHY_PERCENTAGE = 200;

export const WHOLE_NUMBER_ERROR = 'Enter a whole number of 0 or more.';
const MIN_ABOVE_DESIRED_ERROR = 'Min desired capacity must be equal or less than desired capacity.';
const MAX_BELOW_DESIRED_ERROR =
  'Max desired capacity must be equal or greater than desired capacity.';

/** The number fields as typed, so a half-typed value never turns into 0. */
export interface GroupSizeDraft {
  desiredCapacity: string;
  minSize: string;
  maxSize: string;
}

export type GroupSizeErrors = Partial<Record<keyof GroupSizeDraft, string>>;

export interface TargetTrackingDraft {
  policyName: string;
  metricType: TargetTrackingMetricType;
  /** For the request count metric: a target group an Application Load Balancer uses. */
  targetGroupArn: string | null;
  targetValue: string;
  instanceWarmup: string;
  disableScaleIn: boolean;
}

export type TargetTrackingErrors = Partial<
  Record<'policyName' | 'targetGroupArn' | 'targetValue' | 'instanceWarmup', string>
>;

export type HealthyPercentageErrors = Partial<Record<'minHealthy' | 'maxHealthy', string>>;

export function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();
  return WHOLE_NUMBER_PATTERN.test(trimmed) ? Number(trimmed) : null;
}

export function hasErrors(errors: Readonly<Record<string, string | undefined>>): boolean {
  return Object.values(errors).some(Boolean);
}

/** The percentages of the desired capacity that a group keeps to while it replaces instances. */
export function validateHealthyPercentages(
  minHealthy: string,
  maxHealthy: string,
): HealthyPercentageErrors {
  const errors: HealthyPercentageErrors = {};
  const min = parseWholeNumber(minHealthy);
  const max = parseWholeNumber(maxHealthy);
  if (min === null || min > FULL_PERCENTAGE) {
    errors.minHealthy = `Enter a whole number from 0 to ${FULL_PERCENTAGE}.`;
  }
  if (max === null || max < FULL_PERCENTAGE || max > MAX_HEALTHY_PERCENTAGE) {
    errors.maxHealthy = `Enter a whole number from ${FULL_PERCENTAGE} to ${MAX_HEALTHY_PERCENTAGE}.`;
  } else if (min !== null && max - min > FULL_PERCENTAGE) {
    errors.maxHealthy = `Enter at most ${FULL_PERCENTAGE} more than the minimum.`;
  }
  return errors;
}

export function toGroupSizeDraft(size: GroupSizeInput): GroupSizeDraft {
  return {
    desiredCapacity: String(size.desiredCapacity),
    minSize: String(size.minSize),
    maxSize: String(size.maxSize),
  };
}

export function validateGroupSize(draft: GroupSizeDraft): GroupSizeErrors {
  const desired = parseWholeNumber(draft.desiredCapacity);
  const min = parseWholeNumber(draft.minSize);
  const max = parseWholeNumber(draft.maxSize);
  const errors: GroupSizeErrors = {};
  if (desired === null) errors.desiredCapacity = WHOLE_NUMBER_ERROR;
  if (min === null) errors.minSize = WHOLE_NUMBER_ERROR;
  else if (desired !== null && min > desired) errors.minSize = MIN_ABOVE_DESIRED_ERROR;
  if (max === null) errors.maxSize = WHOLE_NUMBER_ERROR;
  else if (desired !== null && max < desired) errors.maxSize = MAX_BELOW_DESIRED_ERROR;
  return errors;
}

/** Call after validateGroupSize found no errors. */
export function toGroupSize(draft: GroupSizeDraft): GroupSizeInput {
  return {
    desiredCapacity: parseWholeNumber(draft.desiredCapacity) ?? 0,
    minSize: parseWholeNumber(draft.minSize) ?? 0,
    maxSize: parseWholeNumber(draft.maxSize) ?? 0,
  };
}

/** Only the sizes that differ from the loaded ones. Call after validateGroupSize found no errors. */
export function toGroupSizeChanges(
  draft: GroupSizeDraft,
  loaded: GroupSizeDraft,
): GroupSizeChanges {
  const next = toGroupSize(draft);
  return {
    desiredCapacity:
      draft.desiredCapacity === loaded.desiredCapacity ? undefined : next.desiredCapacity,
    minSize: draft.minSize === loaded.minSize ? undefined : next.minSize,
    maxSize: draft.maxSize === loaded.maxSize ? undefined : next.maxSize,
  };
}

export function createTargetTrackingDraft(): TargetTrackingDraft {
  return {
    policyName: DEFAULT_POLICY_NAME,
    metricType: 'ASGAverageCPUUtilization',
    targetGroupArn: null,
    targetValue: DEFAULT_TARGET_VALUE,
    instanceWarmup: DEFAULT_INSTANCE_WARMUP_SECONDS,
    disableScaleIn: false,
  };
}

/** The request count metric needs a target group that an Application Load Balancer uses. */
export function usedByApplicationLoadBalancer(targetGroup: TargetGroupOption): boolean {
  return targetGroup.loadBalancers.some(
    (loadBalancer) => loadBalancer.type === APPLICATION_LOAD_BALANCER_TYPE,
  );
}

export function parsePositiveNumber(text: string): number | null {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * existingPolicyNames: the emulator replaces a policy with the same name instead of refusing
 * it, so the form catches the clash.
 */
export function policyNameError(
  policyName: string,
  existingPolicyNames: readonly string[],
): string | undefined {
  const name = policyName.trim();
  if (!name) return 'Enter a scaling policy name.';
  if (name.length > MAX_POLICY_NAME_LENGTH) return 'The name must be no more than 255 characters.';
  if (existingPolicyNames.includes(name)) return 'A scaling policy with this name already exists.';
  return undefined;
}

/** An empty time is not sent, so the one of the group counts. */
export function optionalSecondsError(text: string): string | undefined {
  return text.trim() !== '' && parseWholeNumber(text) === null ? WHOLE_NUMBER_ERROR : undefined;
}

export function validateTargetTracking(
  draft: TargetTrackingDraft,
  existingPolicyNames: readonly string[] = [],
): TargetTrackingErrors {
  const errors: TargetTrackingErrors = {};
  errors.policyName = policyNameError(draft.policyName, existingPolicyNames);
  if (draft.metricType === ALB_REQUEST_COUNT_METRIC && !draft.targetGroupArn) {
    errors.targetGroupArn = 'Choose a target group.';
  }
  if (parsePositiveNumber(draft.targetValue) === null) {
    errors.targetValue = 'Enter a number greater than 0.';
  }
  errors.instanceWarmup = optionalSecondsError(draft.instanceWarmup);
  return errors;
}

/** Call after validateTargetTracking found no errors. */
export function toTargetTrackingInput(draft: TargetTrackingDraft): TargetTrackingPolicyInput {
  return {
    policyType: 'TargetTrackingScaling',
    policyName: draft.policyName.trim(),
    metricType: draft.metricType,
    targetValue: parsePositiveNumber(draft.targetValue) ?? 0,
    instanceWarmup: parseWholeNumber(draft.instanceWarmup) ?? undefined,
    disableScaleIn: draft.disableScaleIn,
    targetGroupArn:
      draft.metricType === ALB_REQUEST_COUNT_METRIC
        ? (draft.targetGroupArn ?? undefined)
        : undefined,
  };
}

/** Only the settings that differ from the loaded ones. The metric goes with its target group. */
export function toTargetTrackingChanges(
  draft: TargetTrackingDraft,
  loadedDraft: TargetTrackingDraft,
): TargetTrackingPolicyChanges {
  const next = toTargetTrackingInput(draft);
  const loaded = toTargetTrackingInput(loadedDraft);
  const isMetricChanged =
    next.metricType !== loaded.metricType || next.targetGroupArn !== loaded.targetGroupArn;
  return {
    policyType: next.policyType,
    metricType: isMetricChanged ? next.metricType : undefined,
    targetGroupArn: isMetricChanged ? next.targetGroupArn : undefined,
    targetValue: next.targetValue === loaded.targetValue ? undefined : next.targetValue,
    disableScaleIn: next.disableScaleIn === loaded.disableScaleIn ? undefined : next.disableScaleIn,
    instanceWarmup:
      next.instanceWarmup === loaded.instanceWarmup ? undefined : (next.instanceWarmup ?? null),
  };
}
