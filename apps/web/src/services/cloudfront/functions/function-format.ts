import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import type { FunctionStage } from '../cloudfront-types';

export const UNPUBLISHED = 'UNPUBLISHED';

/** The console says "Deployed" once a distribution uses the function. */
const STATUSES: Readonly<Record<string, { type: StatusIndicatorProps.Type; label: string }>> = {
  [UNPUBLISHED]: { type: 'stopped', label: 'Unpublished' },
  UNASSOCIATED: { type: 'success', label: 'Published' },
  DEPLOYED: { type: 'success', label: 'Deployed' },
  IN_PROGRESS: { type: 'in-progress', label: 'Updating' },
};

export function functionStatus(status: string): { type: StatusIndicatorProps.Type; label: string } {
  return STATUSES[status] ?? { type: 'info', label: status };
}

export const STAGE_LABELS: Readonly<Record<FunctionStage, string>> = {
  DEVELOPMENT: 'Development',
  LIVE: 'Live',
};
