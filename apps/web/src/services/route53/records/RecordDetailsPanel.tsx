import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../components/CopyableValue';
import type { RecordRouting } from '../route53-types';
import { ProtectionStatus } from './ProtectionStatus';
import { type RecordRow, textOrDash } from './record-rows';
import './records-table.css';

/** What the console calls the value that belongs to a policy. */
const DIFFERENTIATOR_LABELS: Partial<Record<RecordRouting['policy'], string>> = {
  weighted: 'Weight',
  latency: 'Region',
  failover: 'Failover record type',
  geolocation: 'Location',
  geoproximity: 'Endpoint location',
  'ip-based': 'CIDR location',
  'az-affinity': 'Location',
};

/** The side panel of the selected record. */
export function RecordDetailsPanel({ row }: { row: RecordRow }) {
  const { record } = row;
  const isAlias = record.alias !== null;
  const differentiatorLabel = DIFFERENTIATOR_LABELS[record.routing.policy];

  return (
    <KeyValuePairs
      columns={1}
      items={[
        { label: 'Record name', value: <CopyableValue label="Record name" value={row.name} /> },
        { label: 'Record type', value: row.type },
        {
          label: isAlias ? 'Route traffic to' : 'Value',
          value: (
            <CopyableValue label={isAlias ? 'Route traffic to' : 'Value'} value={row.target}>
              <span className="pg-r53-record-value">{row.target}</span>
            </CopyableValue>
          ),
        },
        { label: 'Alias', value: row.alias },
        ...(isAlias
          ? [{ label: 'Evaluate target health', value: row.evaluateTargetHealth }]
          : [{ label: 'TTL (seconds)', value: textOrDash(row.ttl) }]),
        { label: 'Routing policy', value: row.policy },
        { label: 'Record protection', value: <ProtectionStatus row={row} /> },
        ...(differentiatorLabel
          ? [{ label: differentiatorLabel, value: textOrDash(row.differentiator) }]
          : []),
        ...(row.healthCheckId ? [{ label: 'Health check ID', value: row.healthCheckId }] : []),
        ...(row.recordId ? [{ label: 'Record Id', value: row.recordId }] : []),
      ]}
    />
  );
}
