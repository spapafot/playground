import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

const STATE_TYPES = new Map<string, StatusIndicatorProps.Type>([
  ['Active', 'success'],
  ['Pending', 'pending'],
  ['Deleting', 'in-progress'],
  ['Failed', 'error'],
]);

/** The state of a Web Function, a revision or an endpoint. */
export function WebFunctionState({ state }: { state: string }) {
  return <StatusIndicator type={STATE_TYPES.get(state) ?? 'info'}>{state}</StatusIndicator>;
}
