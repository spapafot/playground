import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { stateIndicatorType } from '../../ec2/components/Ec2StateIndicator';
import { formatStateLabel, MISSING_VALUE } from '../../ec2/ec2-format';

/** States only VPC resources have; the rest are EC2's. */
const INDICATOR_TYPES: Readonly<Record<string, StatusIndicatorProps.Type>> = {
  succeeded: 'success',
  enabled: 'success',
  enabling: 'in-progress',
  disabling: 'in-progress',
  resetting: 'in-progress',
  disabled: 'stopped',
  assigning: 'in-progress',
  associating: 'in-progress',
  unassigning: 'in-progress',
  disassociating: 'in-progress',
  disassociated: 'stopped',
  // Endpoints; Instance Connect endpoints and prefix lists name the operation in their state
  'pending-acceptance': 'pending',
  rejected: 'error',
  'pending-verification': 'pending',
  // Client VPN endpoints
  'pending-associate': 'pending',
  'association-failed': 'error',
  authorizing: 'in-progress',
  revoking: 'in-progress',
  verified: 'success',
  expired: 'stopped',
  'create-in-progress': 'in-progress',
  'create-complete': 'success',
  'create-failed': 'error',
  'update-in-progress': 'in-progress',
  'update-complete': 'success',
  'update-failed': 'error',
  'modify-in-progress': 'in-progress',
  'modify-complete': 'success',
  'modify-failed': 'error',
  'restore-in-progress': 'in-progress',
  'restore-complete': 'success',
  'restore-failed': 'error',
  'delete-in-progress': 'in-progress',
  'delete-complete': 'stopped',
  'delete-failed': 'error',
};

interface VpcStateIndicatorProps {
  /** The API's state, for example "available" or "pending-acceptance". */
  state: string | null | undefined;
}

/** "pendingAcceptance" becomes "pending-acceptance", the form of the other states. */
function toKebabCase(state: string): string {
  return state.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
}

/** A state with the console's icon and words: "Pending acceptance" for "pending-acceptance". */
export function VpcStateIndicator({ state }: VpcStateIndicatorProps) {
  if (!state) return <>{MISSING_VALUE}</>;
  const normalized = toKebabCase(state);
  return (
    <StatusIndicator type={INDICATOR_TYPES[normalized] ?? stateIndicatorType(normalized)}>
      {formatStateLabel(normalized.replaceAll('-', ' '))}
    </StatusIndicator>
  );
}
