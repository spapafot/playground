import { isWholeNumberIn } from '../shared/whole-number';
import { parsePositiveNumber, parseWholeNumber, policyNameError } from './asg-forms';
import type {
  PredictiveMetricType,
  PredictivePolicyChanges,
  PredictivePolicyInput,
  ScalingPolicySummary,
  TargetGroupOption,
} from './auto-scaling-groups-types';
import { targetGroupArnOf } from './scaling-policy-forms';

export const ALB_REQUEST_COUNT_PAIR: PredictiveMetricType = 'ALBRequestCount';
export const MAX_PRE_LAUNCH_SECONDS = 3600;
export const MAX_BUFFER_PERCENT = 100;
const DEFAULT_TARGET_VALUE = '40';
export const DEFAULT_PRE_LAUNCH_SECONDS = '300';
const DEFAULT_BUFFER_PERCENT = '10';

/** The number fields as typed. */
export interface PredictivePolicyDraft {
  policyName: string;
  scalesFromForecast: boolean;
  metricType: PredictiveMetricType;
  /** For the request count: a target group an Application Load Balancer uses. */
  targetGroupArn: string | null;
  targetValue: string;
  preLaunchSeconds: string;
  mayExceedMaximum: boolean;
  bufferPercent: string;
}

export type PredictivePolicyErrors = Partial<
  Record<
    'policyName' | 'targetGroupArn' | 'targetValue' | 'preLaunchSeconds' | 'bufferPercent',
    string
  >
>;

export const EMPTY_PREDICTIVE_POLICY: PredictivePolicyDraft = {
  policyName: '',
  scalesFromForecast: false,
  metricType: 'ASGCPUUtilization',
  targetGroupArn: null,
  targetValue: DEFAULT_TARGET_VALUE,
  preLaunchSeconds: DEFAULT_PRE_LAUNCH_SECONDS,
  mayExceedMaximum: false,
  bufferPercent: DEFAULT_BUFFER_PERCENT,
};

export function toPredictivePolicyDraft(
  policy: ScalingPolicySummary,
  targetGroups: readonly TargetGroupOption[],
): PredictivePolicyDraft {
  const { predictive } = policy;
  if (!predictive) return { ...EMPTY_PREDICTIVE_POLICY, policyName: policy.policyName };
  return {
    policyName: policy.policyName,
    scalesFromForecast: predictive.scalesFromForecast,
    metricType:
      (predictive.metricType as PredictiveMetricType | null) ?? EMPTY_PREDICTIVE_POLICY.metricType,
    targetGroupArn: targetGroupArnOf(predictive.resourceLabel, targetGroups),
    targetValue: String(predictive.targetValue ?? ''),
    preLaunchSeconds: String(predictive.schedulingBufferSeconds ?? ''),
    mayExceedMaximum: predictive.maxCapacityBuffer !== null,
    bufferPercent: String(predictive.maxCapacityBuffer ?? DEFAULT_BUFFER_PERCENT),
  };
}

export function validatePredictivePolicy(
  draft: PredictivePolicyDraft,
  takenNames: readonly string[],
): PredictivePolicyErrors {
  const errors: PredictivePolicyErrors = {};
  errors.policyName = policyNameError(draft.policyName, takenNames);
  if (draft.metricType === ALB_REQUEST_COUNT_PAIR && !draft.targetGroupArn) {
    errors.targetGroupArn = 'Choose a target group.';
  }
  if (parsePositiveNumber(draft.targetValue) === null) {
    errors.targetValue = 'Enter a number greater than 0.';
  }
  if (
    draft.preLaunchSeconds.trim() !== '' &&
    !isWholeNumberIn(draft.preLaunchSeconds, 0, MAX_PRE_LAUNCH_SECONDS)
  ) {
    errors.preLaunchSeconds = `Enter a whole number from 0 to ${MAX_PRE_LAUNCH_SECONDS}.`;
  }
  if (draft.mayExceedMaximum && !isWholeNumberIn(draft.bufferPercent, 0, MAX_BUFFER_PERCENT)) {
    errors.bufferPercent = `Enter a whole number from 0 to ${MAX_BUFFER_PERCENT}.`;
  }
  return errors;
}

/** Call after validatePredictivePolicy found no errors. */
export function toPredictivePolicyInput(draft: PredictivePolicyDraft): PredictivePolicyInput {
  return {
    policyType: 'PredictiveScaling',
    policyName: draft.policyName.trim(),
    metricType: draft.metricType,
    targetValue: Number(draft.targetValue),
    scalesFromForecast: draft.scalesFromForecast,
    schedulingBufferSeconds: parseWholeNumber(draft.preLaunchSeconds) ?? undefined,
    maxCapacityBuffer: draft.mayExceedMaximum ? Number(draft.bufferPercent) : undefined,
    targetGroupArn:
      draft.metricType === ALB_REQUEST_COUNT_PAIR ? (draft.targetGroupArn ?? undefined) : undefined,
  };
}

/** Only the settings that differ from the loaded ones. The metric goes with its target group. */
export function toPredictivePolicyChanges(
  draft: PredictivePolicyDraft,
  loadedDraft: PredictivePolicyDraft,
): PredictivePolicyChanges {
  const next = toPredictivePolicyInput(draft);
  const loaded = toPredictivePolicyInput(loadedDraft);
  const isMetricChanged =
    next.metricType !== loaded.metricType || next.targetGroupArn !== loaded.targetGroupArn;
  return {
    policyType: next.policyType,
    metricType: isMetricChanged ? next.metricType : undefined,
    targetGroupArn: isMetricChanged ? next.targetGroupArn : undefined,
    targetValue: next.targetValue === loaded.targetValue ? undefined : next.targetValue,
    scalesFromForecast:
      next.scalesFromForecast === loaded.scalesFromForecast ? undefined : next.scalesFromForecast,
    schedulingBufferSeconds:
      next.schedulingBufferSeconds === loaded.schedulingBufferSeconds
        ? undefined
        : (next.schedulingBufferSeconds ?? null),
    maxCapacityBuffer:
      next.maxCapacityBuffer === loaded.maxCapacityBuffer
        ? undefined
        : (next.maxCapacityBuffer ?? null),
  };
}
