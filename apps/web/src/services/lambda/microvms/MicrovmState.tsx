import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

const STATE_TYPES = new Map<string, StatusIndicatorProps.Type>([
  ['CREATED', 'success'],
  ['UPDATED', 'success'],
  ['SUCCESSFUL', 'success'],
  ['RUNNING', 'success'],
  ['ACTIVE', 'success'],
  ['CREATING', 'in-progress'],
  ['UPDATING', 'in-progress'],
  ['IN_PROGRESS', 'in-progress'],
  ['PENDING', 'pending'],
  ['SUSPENDING', 'in-progress'],
  ['TERMINATING', 'in-progress'],
  ['DELETING', 'in-progress'],
  ['SUSPENDED', 'stopped'],
  ['TERMINATED', 'stopped'],
  ['INACTIVE', 'stopped'],
  ['DELETED', 'stopped'],
]);

/** "CREATE_FAILED" as "Create failed". */
export function stateLabel(state: string): string {
  const words = state.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The state of an image, a version, a build or a MicroVM. */
export function MicrovmState({ state }: { state: string }) {
  const type = STATE_TYPES.get(state) ?? (state.includes('FAILED') ? 'error' : 'info');
  return <StatusIndicator type={type}>{stateLabel(state)}</StatusIndicator>;
}
