import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

const STATE_TYPES = new Map<string, StatusIndicatorProps.Type>([
  ['ACTIVE', 'success'],
  ['PENDING', 'pending'],
  ['DELETING', 'in-progress'],
  ['INACTIVE', 'stopped'],
  ['FAILED', 'error'],
  ['DELETE_FAILED', 'error'],
]);

/** "ACTIVE" as "Active", "DELETE_FAILED" as "Delete failed". */
function stateLabel(state: string): string {
  const words = state.toLowerCase().replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function NetworkConnectorState({ state }: { state: string }) {
  return (
    <StatusIndicator type={STATE_TYPES.get(state) ?? 'info'}>{stateLabel(state)}</StatusIndicator>
  );
}
