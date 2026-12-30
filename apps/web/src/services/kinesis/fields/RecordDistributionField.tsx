import FormField from '@cloudscape-design/components/form-field';
import Tiles from '@cloudscape-design/components/tiles';

import { RECORD_DISTRIBUTION_LABELS } from '../kinesis-format';
import type { RecordDistribution } from '../kinesis-types';

interface RecordDistributionFieldProps {
  value: RecordDistribution;
  onChange: (value: RecordDistribution) => void;
}

export function RecordDistributionField({ value, onChange }: RecordDistributionFieldProps) {
  return (
    <FormField label="Strategy" stretch>
      <Tiles
        value={value}
        items={[
          {
            value: 'USER_PARTITION_KEY',
            label: RECORD_DISTRIBUTION_LABELS.USER_PARTITION_KEY,
            description:
              'Use this mode when your application requires ordered processing or stateful workloads that need records with the same partition key routed to the same shard. In this mode, the customer manages the partition key strategy.',
          },
          {
            value: 'AUTO',
            label: RECORD_DISTRIBUTION_LABELS.AUTO,
            description:
              'Use this mode for stateless workloads where record ordering is not required.',
          },
        ]}
        onChange={({ detail }) => onChange(detail.value === 'AUTO' ? 'AUTO' : 'USER_PARTITION_KEY')}
      />
    </FormField>
  );
}
