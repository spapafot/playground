import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';

import { TUNNEL_BANDWIDTH_LABELS } from './vpn-connection-format';
import type { TunnelBandwidth } from './vpn-connections-api';

interface TunnelBandwidthFieldProps {
  value: TunnelBandwidth;
  onChange: (value: TunnelBandwidth) => void;
}

/** Only a connection to a transit gateway has the choice. */
export function TunnelBandwidthField({ value, onChange }: TunnelBandwidthFieldProps) {
  return (
    <FormField label="Tunnel bandwidth">
      <RadioGroup
        value={value}
        items={[
          {
            value: 'standard',
            label: TUNNEL_BANDWIDTH_LABELS.standard,
            description: 'Up to 1.25 Gbps for each tunnel.',
          },
          {
            value: 'large',
            label: TUNNEL_BANDWIDTH_LABELS.large,
            description: 'Up to 5 Gbps for each tunnel.',
          },
        ]}
        onChange={({ detail }) => onChange(detail.value === 'large' ? 'large' : 'standard')}
      />
    </FormField>
  );
}
