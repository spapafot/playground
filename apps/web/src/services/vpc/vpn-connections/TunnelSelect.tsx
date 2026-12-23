import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';

import type { VpnTunnel } from './vpn-connections-api';

const CONTROL_ID = 'vpn-tunnel';

interface TunnelSelectProps {
  tunnels: readonly VpnTunnel[];
  outsideIpAddress: string | null;
  showErrors: boolean;
  onChange: (outsideIpAddress: string) => void;
}

/** "VPN tunnel outside IP address", for the changes that take one tunnel at a time. */
export function TunnelSelect({
  tunnels,
  outsideIpAddress,
  showErrors,
  onChange,
}: TunnelSelectProps) {
  const options = tunnels.map((tunnel, index) => ({
    value: tunnel.outsideIpAddress,
    label: `${tunnel.outsideIpAddress} (tunnel ${index + 1})`,
  }));
  return (
    <FormField
      label="VPN tunnel outside IP address"
      description="Each tunnel is changed on its own, so the other one can carry the traffic."
      controlId={CONTROL_ID}
      errorText={showErrors && !outsideIpAddress ? 'Select a tunnel.' : undefined}
    >
      <Select
        controlId={CONTROL_ID}
        placeholder="Select a tunnel"
        empty="No tunnels"
        options={options}
        selectedOption={options.find((option) => option.value === outsideIpAddress) ?? null}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}
