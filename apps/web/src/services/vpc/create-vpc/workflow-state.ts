import type { VpcWorkflowResult } from './create-vpc-api';

/**
 * The "VPC and more" result travels to the workflow page in the router state, so a reload or
 * a shared link finds none and the page says so instead of running anything again.
 */
interface WorkflowLocationState {
  workflow: VpcWorkflowResult;
}

export function workflowState(workflow: VpcWorkflowResult): WorkflowLocationState {
  return { workflow };
}

function isWorkflowResult(value: unknown): value is VpcWorkflowResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    'steps' in value &&
    Array.isArray(value.steps) &&
    'status' in value
  );
}

export function workflowFromState(state: unknown): VpcWorkflowResult | null {
  if (typeof state !== 'object' || state === null || !('workflow' in state)) return null;
  return isWorkflowResult(state.workflow) ? state.workflow : null;
}
