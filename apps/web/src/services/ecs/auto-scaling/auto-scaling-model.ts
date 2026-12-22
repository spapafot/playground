/** Service auto scaling: the API's shapes and the form of Create service and Update service. */

export type ScalingMetric =
  'ECSServiceAverageCPUUtilization' | 'ECSServiceAverageMemoryUtilization';

export interface ScalingPolicyInput {
  policyName: string;
  metric: ScalingMetric;
  targetValue: number;
  scaleOutCooldown: number;
  scaleInCooldown: number;
  disableScaleIn: boolean;
}

export interface AutoScalingInput {
  minCapacity: number;
  maxCapacity: number;
  policies: ScalingPolicyInput[];
}

export interface ServiceScalingPolicy {
  policyName: string;
  policyType: string;
  /** null for a step or custom metric policy. */
  metric: string | null;
  targetValue: number | null;
  scaleOutCooldown: number | null;
  scaleInCooldown: number | null;
  disableScaleIn: boolean;
  alarmNames: string[];
}

export interface ServiceScalingActivity {
  activityId: string;
  description: string | null;
  cause: string | null;
  statusCode: string | null;
  statusMessage: string | null;
  startTime: string | null;
  endTime: string | null;
}

export interface ServiceAutoScaling {
  minCapacity: number;
  maxCapacity: number;
  policies: ServiceScalingPolicy[];
  activities: ServiceScalingActivity[];
}

export interface ScalingPolicyDraft {
  /** Keeps a row's fields together while other rows are removed. */
  id: string;
  policyName: string;
  metric: ScalingMetric;
  targetValue: string;
  scaleOutCooldown: string;
  scaleInCooldown: string;
  disableScaleIn: boolean;
}

export interface AutoScalingValues {
  enabled: boolean;
  minCapacity: string;
  maxCapacity: string;
  policies: ScalingPolicyDraft[];
}

export interface ScalingPolicyErrors {
  policyName?: string;
  metric?: string;
  targetValue?: string;
  scaleOutCooldown?: string;
  scaleInCooldown?: string;
}

export interface AutoScalingErrors {
  minCapacity?: string;
  maxCapacity?: string;
  /** By row, in the order of the values' policies. */
  policies: ScalingPolicyErrors[];
}

const SCALING_METRICS: readonly ScalingMetric[] = [
  'ECSServiceAverageCPUUtilization',
  'ECSServiceAverageMemoryUtilization',
];
/** One policy per metric, which is what Application Auto Scaling takes. */
export const MAX_POLICIES = SCALING_METRICS.length;
const MAX_CAPACITY = 10_000;
const MAX_POLICY_NAME_LENGTH = 256;
const MAX_TARGET_PERCENT = 100;
const MAX_COOLDOWN_SECONDS = 86_400;
const DEFAULT_TARGET_PERCENT = '70';
const DEFAULT_COOLDOWN_SECONDS = '300';
const WHOLE_NUMBER = /^\d+$/;
const DECIMAL_NUMBER = /^\d+(\.\d+)?$/;

export const NO_AUTO_SCALING_ERRORS: AutoScalingErrors = { policies: [] };
export const DEFAULT_AUTO_SCALING: AutoScalingValues = {
  enabled: false,
  minCapacity: '1',
  maxCapacity: '10',
  policies: [],
};

function isScalingMetric(metric: string | null): metric is ScalingMetric {
  return SCALING_METRICS.some((candidate) => candidate === metric);
}

/** A policy the form shows; a step scaling policy, for example, is only listed. */
export function isEditablePolicy(policy: ServiceScalingPolicy): boolean {
  return isScalingMetric(policy.metric);
}

export function newPolicyDraft(policies: readonly ScalingPolicyDraft[]): ScalingPolicyDraft {
  const metric =
    SCALING_METRICS.find((candidate) => policies.every((policy) => policy.metric !== candidate)) ??
    'ECSServiceAverageCPUUtilization';
  return {
    id: crypto.randomUUID(),
    policyName: '',
    metric,
    targetValue: DEFAULT_TARGET_PERCENT,
    scaleOutCooldown: DEFAULT_COOLDOWN_SECONDS,
    scaleInCooldown: DEFAULT_COOLDOWN_SECONDS,
    disableScaleIn: false,
  };
}

/** The form of a service as it is; without auto scaling, the defaults of a create. */
export function fromServiceAutoScaling(autoScaling: ServiceAutoScaling | null): AutoScalingValues {
  if (!autoScaling) return DEFAULT_AUTO_SCALING;
  return {
    enabled: true,
    minCapacity: String(autoScaling.minCapacity),
    maxCapacity: String(autoScaling.maxCapacity),
    policies: autoScaling.policies.flatMap((policy) =>
      isScalingMetric(policy.metric)
        ? [
            {
              id: policy.policyName,
              policyName: policy.policyName,
              metric: policy.metric,
              targetValue: String(policy.targetValue ?? ''),
              scaleOutCooldown: String(policy.scaleOutCooldown ?? DEFAULT_COOLDOWN_SECONDS),
              scaleInCooldown: String(policy.scaleInCooldown ?? DEFAULT_COOLDOWN_SECONDS),
              disableScaleIn: policy.disableScaleIn,
            },
          ]
        : [],
    ),
  };
}

function wholeNumberError(value: string, max: number): string | undefined {
  if (!WHOLE_NUMBER.test(value.trim())) return 'Enter a whole number.';
  return Number(value) > max ? `Enter a number up to ${max}.` : undefined;
}

function targetValueError(value: string): string | undefined {
  const isPercent =
    DECIMAL_NUMBER.test(value.trim()) && Number(value) > 0 && Number(value) <= MAX_TARGET_PERCENT;
  return isPercent ? undefined : `Enter a number above 0, up to ${MAX_TARGET_PERCENT}.`;
}

function policyNameError(name: string, isRepeated: boolean, isReserved: boolean) {
  if (!name.trim()) return 'Enter a policy name.';
  if (name.length > MAX_POLICY_NAME_LENGTH) {
    return `The name can have up to ${MAX_POLICY_NAME_LENGTH} characters.`;
  }
  return isRepeated || isReserved ? 'The service already has a policy with this name.' : undefined;
}

function validatePolicy(
  policy: ScalingPolicyDraft,
  earlier: readonly ScalingPolicyDraft[],
  otherPolicyNames: readonly string[],
): ScalingPolicyErrors {
  return {
    policyName: policyNameError(
      policy.policyName,
      earlier.some(({ policyName }) => policyName === policy.policyName),
      otherPolicyNames.includes(policy.policyName),
    ),
    metric: earlier.some(({ metric }) => metric === policy.metric)
      ? 'Another policy already follows this metric.'
      : undefined,
    targetValue: targetValueError(policy.targetValue),
    scaleOutCooldown: wholeNumberError(policy.scaleOutCooldown, MAX_COOLDOWN_SECONDS),
    scaleInCooldown: wholeNumberError(policy.scaleInCooldown, MAX_COOLDOWN_SECONDS),
  };
}

/** Auto scaling moves a desired count outside its limits at once, so the form asks for one inside. */
export function validateAutoScaling(
  values: AutoScalingValues,
  desiredCount: string,
  otherPolicyNames: readonly string[] = [],
): AutoScalingErrors {
  if (!values.enabled) return NO_AUTO_SCALING_ERRORS;
  const minError = wholeNumberError(values.minCapacity, MAX_CAPACITY);
  const maxError = wholeNumberError(values.maxCapacity, MAX_CAPACITY);
  const minimum = Number(values.minCapacity);
  const maximum = Number(values.maxCapacity);
  const desired = WHOLE_NUMBER.test(desiredCount.trim()) ? Number(desiredCount) : null;

  function limitError(isOutside: boolean, side: string): string | undefined {
    return isOutside ? `The desired tasks (${desiredCount}) are ${side}.` : undefined;
  }

  return {
    minCapacity:
      minError ?? limitError(desired !== null && desired < minimum, 'below this minimum'),
    maxCapacity:
      maxError ??
      (!minError && maximum < minimum
        ? 'The maximum number of tasks must be at least the minimum.'
        : limitError(desired !== null && desired > maximum, 'above this maximum')),
    policies: values.policies.map((policy, index) =>
      validatePolicy(policy, values.policies.slice(0, index), otherPolicyNames),
    ),
  };
}

export function hasAutoScalingErrors(errors: AutoScalingErrors): boolean {
  return [errors.minCapacity, errors.maxCapacity, ...errors.policies.flatMap(Object.values)].some(
    (error) => error !== undefined,
  );
}

/** undefined while auto scaling is off. Call it only with values that have no errors. */
export function toAutoScalingInput(values: AutoScalingValues): AutoScalingInput | undefined {
  if (!values.enabled) return undefined;
  return {
    minCapacity: Number(values.minCapacity),
    maxCapacity: Number(values.maxCapacity),
    policies: values.policies.map((policy) => ({
      policyName: policy.policyName,
      metric: policy.metric,
      targetValue: Number(policy.targetValue),
      scaleOutCooldown: Number(policy.scaleOutCooldown),
      scaleInCooldown: Number(policy.scaleInCooldown),
      disableScaleIn: policy.disableScaleIn,
    })),
  };
}
