import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import type { ImageScan } from './scanning-queries';

const FREQUENCY_LABELS: Readonly<Record<string, string>> = {
  MANUAL: 'Manual',
  SCAN_ON_PUSH: 'Scan on push',
  CONTINUOUS_SCAN: 'Continuous scan',
};

const STATUS_LABELS: Readonly<Record<string, { type: StatusIndicatorProps.Type; label: string }>> =
  {
    IN_PROGRESS: { type: 'in-progress', label: 'In progress' },
    PENDING: { type: 'pending', label: 'Pending' },
    ACTIVE: { type: 'success', label: 'Active' },
    COMPLETE: { type: 'success', label: 'Complete' },
    FAILED: { type: 'error', label: 'Failed' },
    UNSUPPORTED_IMAGE: { type: 'warning', label: 'Unsupported image' },
    SCAN_ELIGIBILITY_EXPIRED: { type: 'stopped', label: 'Scan eligibility expired' },
    FINDINGS_UNAVAILABLE: { type: 'stopped', label: 'Findings unavailable' },
    LIMIT_EXCEEDED: { type: 'error', label: 'Limit exceeded' },
    IMAGE_ARCHIVED: { type: 'stopped', label: 'Image archived' },
  };

// The order of the console, from the most to the least severe
const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFORMATIONAL', 'UNDEFINED'];

export function formatScanFrequency(frequency: string): string {
  return FREQUENCY_LABELS[frequency] ?? frequency;
}

export function scanStatusLabel(status: string): {
  type: StatusIndicatorProps.Type;
  label: string;
} {
  return STATUS_LABELS[status] ?? { type: 'info', label: status || EMPTY_VALUE };
}

export function formatSeverity(severity: string): string {
  return `${severity.charAt(0)}${severity.slice(1).toLowerCase()}`;
}

/** "1 Critical, 2 High", or "None" for a scan without findings. */
export function formatSeverityCounts(counts: ImageScan['severityCounts']): string {
  const texts = SEVERITIES.filter((severity) => (counts[severity] ?? 0) > 0).map(
    (severity) => `${counts[severity]} ${formatSeverity(severity)}`,
  );
  return texts.length > 0 ? texts.join(', ') : 'None';
}

/** Orders severities from the most to the least severe. */
export function compareSeverities(left: string, right: string): number {
  return SEVERITIES.indexOf(left) - SEVERITIES.indexOf(right);
}
