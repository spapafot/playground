import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';

import { stateIndicatorType } from '../../ec2/components/Ec2StateIndicator';
import { formatStateLabel, MISSING_VALUE } from '../../ec2/ec2-format';

/** States only VPC resources have; the rest are EC2's. */
const INDICATOR_TYPES: Readonly<Record<string, StatusIndicatorProps.Type>> = {
  succeeded: 'success',
  assigning: 'in-progress',
  associating: 'in-progress',
  unassigning: 'in-progress',
  disassociating: 'in-progress',
  disassociated: 'stopped',
};

interface VpcStateIndicatorProps {
  /** The API's state, for example "available" or "pending-acceptance". */
  state: string | null | undefined;
}

/** A state with the console's icon and words: "Pending acceptance" for "pending-acceptance". */
export function VpcStateIndicator({ state }: VpcStateIndicatorProps) {
  if (!state) return <>{MISSING_VALUE}</>;
  const normalized = state.toLowerCase();
  return (
    <StatusIndicator type={INDICATOR_TYPES[normalized] ?? stateIndicatorType(normalized)}>
      {formatStateLabel(normalized.replaceAll('-', ' '))}
    </StatusIndicator>
  );
}
