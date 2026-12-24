import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { formatValue } from '../ec2-format';
import type { ElasticIpSummary } from './elastic-ip-types';

/** The reverse DNS record of an address, or that a change of it is still being applied. */
export function ReverseDnsRecord({ address }: { address: ElasticIpSummary }) {
  if (!address.reverseDnsUpdateStatus) return <>{formatValue(address.reverseDnsRecord)}</>;
  return (
    <StatusIndicator type="pending">
      {address.reverseDnsRecord ?? 'Removal pending'}
    </StatusIndicator>
  );
}
