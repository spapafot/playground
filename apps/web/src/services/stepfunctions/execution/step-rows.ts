import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import { formatElapsed, millisecondsBetween } from '../stepfunctions-format';
import type { StateRun, StateRunStatus } from './state-runs';
import { taskResource, type TaskResource } from './task-resource';

const FULL_PERCENT = 100;

export const STEP_STATUSES: Record<
  StateRunStatus,
  { label: string; type: StatusIndicatorProps.Type }
> = {
  IN_PROGRESS: { label: 'In progress', type: 'in-progress' },
  SUCCEEDED: { label: 'Succeeded', type: 'success' },
  CAUGHT_ERROR: { label: 'Caught error', type: 'warning' },
  FAILED: { label: 'Failed', type: 'error' },
  CANCELED: { label: 'Canceled', type: 'stopped' },
};

/** One turn of a state with the texts of its columns, which the filter looks through. */
export interface StepRow {
  run: StateRun;
  id: number;
  name: string;
  type: string;
  statusText: string;
  resource: TaskResource | null;
  resourceText: string;
  durationText: string;
  startedAfterText: string;
  /** Where the turn lies in the execution, in percent. */
  timeline: { start: number; width: number } | null;
}

/** `start` and `end` are the times of the first and the last event that is known. */
export function toStepRow(run: StateRun, start: string | null, end: string | null): StepRow {
  const total = millisecondsBetween(start, end);
  const startedAfter = millisecondsBetween(start, run.enteredAt);
  const shown = millisecondsBetween(run.enteredAt, run.exitedAt ?? end);
  const resource = taskResource(run.call);
  return {
    run,
    id: run.id,
    name: run.name,
    type: run.type,
    statusText: STEP_STATUSES[run.status].label,
    resource,
    resourceText: resource?.label ?? EMPTY_VALUE,
    durationText: formatElapsed(millisecondsBetween(run.enteredAt, run.exitedAt)),
    startedAfterText: formatElapsed(startedAfter),
    timeline:
      total && startedAfter !== null && shown !== null
        ? { start: (startedAfter / total) * FULL_PERCENT, width: (shown / total) * FULL_PERCENT }
        : null,
  };
}
