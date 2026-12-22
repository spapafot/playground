import { EMPTY_VALUE } from '../../../config';

export const SCALING_METRIC_LABELS: Readonly<Record<string, string>> = {
  ECSServiceAverageCPUUtilization: 'Average CPU utilization',
  ECSServiceAverageMemoryUtilization: 'Average memory utilization',
  ALBRequestCountPerTarget: 'Request count per target',
};

const POLICY_TYPE_LABELS: Readonly<Record<string, string>> = {
  TargetTrackingScaling: 'Target tracking',
  StepScaling: 'Step scaling',
  PredictiveScaling: 'Predictive scaling',
};

export function formatScalingMetric(metric: string | null): string {
  return metric ? (SCALING_METRIC_LABELS[metric] ?? metric) : EMPTY_VALUE;
}

export function formatPolicyType(policyType: string): string {
  return POLICY_TYPE_LABELS[policyType] ?? policyType;
}

export function formatSeconds(seconds: number | null): string {
  return seconds === null ? EMPTY_VALUE : `${seconds} seconds`;
}
