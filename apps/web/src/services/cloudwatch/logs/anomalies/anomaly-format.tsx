import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import {
  EVALUATION_FREQUENCIES,
  type EvaluationFrequency,
} from '../log-group/settings/log-settings-types';

export const FREQUENCY_LABELS: Record<EvaluationFrequency, string> = {
  ONE_MIN: '1 min',
  FIVE_MIN: '5 min',
  TEN_MIN: '10 min',
  FIFTEEN_MIN: '15 min',
  THIRTY_MIN: '30 min',
  ONE_HOUR: '1 hour',
};

export const FREQUENCY_OPTIONS = EVALUATION_FREQUENCIES.map((frequency) => ({
  value: frequency,
  label: FREQUENCY_LABELS[frequency],
}));

export function formatFrequency(frequency: string | null): string {
  return frequency && frequency in FREQUENCY_LABELS
    ? FREQUENCY_LABELS[frequency as EvaluationFrequency]
    : '-';
}

const STATUS_TYPES: Record<string, StatusIndicatorProps.Type> = {
  INITIALIZING: 'pending',
  TRAINING: 'in-progress',
  ANALYZING: 'success',
  PAUSED: 'stopped',
  FAILED: 'error',
  DELETED: 'stopped',
};

export function DetectorStatus({ status }: { status: string }) {
  const label = status.charAt(0) + status.slice(1).toLowerCase();
  return <StatusIndicator type={STATUS_TYPES[status] ?? 'info'}>{label}</StatusIndicator>;
}

export function formatVisibility(days: number | null): string {
  return days === null ? '-' : `${days} days`;
}
