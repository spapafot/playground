import type { TargetInputType } from './rule-target-model';

/** The console's choices of "Configure target input". */
export const TARGET_INPUT_LABELS: Record<TargetInputType, string> = {
  event: 'Matched event',
  path: 'Part of the matched event',
  constant: 'Constant (JSON text)',
  transformer: 'Input transformer',
};
