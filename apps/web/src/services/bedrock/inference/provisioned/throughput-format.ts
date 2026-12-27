import { EMPTY_VALUE } from '../../../../config';
import type { StatusDisplay } from '../../bedrock-format';
import type { CommitmentTerm, ProvisionedThroughput } from '../inference-types';

const STATUSES: Record<string, StatusDisplay> = {
  Creating: { type: 'in-progress', label: 'Creating' },
  InService: { type: 'success', label: 'In service' },
  Updating: { type: 'in-progress', label: 'Updating' },
  Failed: { type: 'error', label: 'Failed' },
};

export function throughputStatus(status: string | null): StatusDisplay | null {
  if (!status) return null;
  return STATUSES[status] ?? { type: 'info', label: status };
}

/** Whether the status still changes by itself, so that the pages refresh. */
export function isThroughputSettling(status: string | null): boolean {
  return status === 'Creating' || status === 'Updating';
}

export const COMMITMENT_TERM_LABELS: Record<CommitmentTerm, string> = {
  OneMonth: '1 month',
  SixMonths: '6 months',
};

export function commitmentTermLabel(term: string | null): string {
  if (term === null) return 'No commitment';
  return COMMITMENT_TERM_LABELS[term as CommitmentTerm] ?? (term || EMPTY_VALUE);
}

/** The counters of the console's Overview. One that is being created is not active yet. */
export function countByState(throughputs: readonly ProvisionedThroughput[]) {
  const count = (status: string) => throughputs.filter((item) => item.status === status).length;
  const active = count('InService');
  const failed = count('Failed');
  const updating = count('Updating');
  return [
    { label: 'Active', count: active },
    { label: 'Failed', count: failed },
    { label: 'Updating', count: updating },
    { label: 'Inactive', count: throughputs.length - active - failed - updating },
  ];
}
