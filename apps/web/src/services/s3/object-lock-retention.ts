import type { RetentionMode, RetentionUnit } from './s3-types';

export const RETENTION_MODES: Array<{ value: RetentionMode; label: string; description: string }> =
  [
    {
      value: 'GOVERNANCE',
      label: 'Governance',
      description:
        'Users with specific IAM permissions can overwrite or delete protected object versions ' +
        'during the retention period.',
    },
    {
      value: 'COMPLIANCE',
      label: 'Compliance',
      description:
        'No users can overwrite or delete protected object versions during the retention period.',
    },
  ];

export const RETENTION_UNIT_LABELS: Record<RetentionUnit, string> = {
  days: 'Days',
  years: 'Years',
};

export function formatRetentionMode(mode: RetentionMode): string {
  return RETENTION_MODES.find((option) => option.value === mode)?.label ?? mode;
}

/** "1 day", "30 days", "2 years". */
export function formatRetentionPeriod(period: number, unit: RetentionUnit): string {
  return `${period} ${period === 1 ? unit.slice(0, -1) : unit}`;
}

export const LEGAL_HOLD_DESCRIPTION =
  'Prevents an object version from being overwritten or deleted until you explicitly remove the ' +
  'legal hold.';
export const RETENTION_DESCRIPTION =
  'Prevents an object version from being overwritten or deleted until the retain until date.';
