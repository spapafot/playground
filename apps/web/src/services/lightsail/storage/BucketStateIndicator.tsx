import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { formatState } from '../lightsail-format';

const OK_STATE = 'OK';

/** A bucket's state code: "OK" as the API writes it, anything else (Unknown) as a warning. */
export function BucketStateIndicator({ state }: { state: string }) {
  return state === OK_STATE ? (
    <StatusIndicator type="success">{OK_STATE}</StatusIndicator>
  ) : (
    <StatusIndicator type="warning">{formatState(state)}</StatusIndicator>
  );
}
