import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { formatStateLabel, MISSING_VALUE } from '../ec2-format';

/**
 * Indicator types for the states EC2, EBS, ELB and Auto Scaling report. Instance states first,
 * then the generic resource states; anything else shows as info.
 */
const INDICATOR_TYPES: Readonly<Record<string, StatusIndicatorProps.Type>> = {
  pending: 'pending',
  running: 'success',
  stopping: 'pending',
  stopped: 'stopped',
  'shutting-down': 'pending',
  terminated: 'stopped',

  available: 'success',
  'in-use': 'success',
  active: 'success',
  completed: 'success',
  attached: 'success',
  enabled: 'success',
  associated: 'success',
  healthy: 'success',
  creating: 'in-progress',
  provisioning: 'in-progress',
  modifying: 'in-progress',
  optimizing: 'in-progress',
  attaching: 'in-progress',
  detaching: 'in-progress',
  enabling: 'in-progress',
  disabling: 'in-progress',
  deleting: 'in-progress',
  deleted: 'stopped',
  detached: 'stopped',
  disabled: 'stopped',
  unhealthy: 'error',
  error: 'error',
  failed: 'error',
  impaired: 'warning',

  // VPC associations of a security group
  associating: 'in-progress',
  disassociating: 'in-progress',
  'association-failed': 'error',
  'disassociation-failed': 'error',

  // Capacity Reservations
  assessing: 'in-progress',
  'payment-pending': 'pending',
  scheduled: 'pending',
  delayed: 'warning',
  cancelling: 'in-progress',
  cancelled: 'stopped',
  expired: 'stopped',
  'payment-failed': 'error',
  unsupported: 'error',

  // Reserved Instances
  queued: 'pending',
  'queued-deleted': 'stopped',
  retired: 'stopped',

  // Spot requests
  open: 'pending',
  submitted: 'in-progress',
  closed: 'stopped',
  cancelled_running: 'warning',
  cancelled_terminating: 'in-progress',
};

interface Ec2StateIndicatorProps {
  /** The API's state value, for example "running" or "in-use". */
  state: string | null | undefined;
  /** Replaces the capitalised state where the console words it differently. */
  label?: string;
}

/** The indicator type of a state, for tables that sort or filter by it. */
export function stateIndicatorType(state: string): StatusIndicatorProps.Type {
  return INDICATOR_TYPES[state.toLowerCase()] ?? 'info';
}

/** A state with the console's icon and capitalised label: "Running", "Stopped", "In-use". */
export function Ec2StateIndicator({ state, label }: Ec2StateIndicatorProps) {
  if (!state) return <>{MISSING_VALUE}</>;
  return (
    <StatusIndicator type={stateIndicatorType(state)}>
      {label ?? formatStateLabel(state)}
    </StatusIndicator>
  );
}
