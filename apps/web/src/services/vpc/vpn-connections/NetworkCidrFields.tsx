import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { OptionalLabel } from '../components/OptionalLabel';
import { ANY_NETWORK, validateNetworkCidrs } from './network-cidrs';
import type { InsideIpVersion, VpnNetworkCidrs } from './vpn-connections-api';

const SIDES = [
  { key: 'localNetworkCidr', side: 'Local', owner: 'the customer gateway (on-premises) side' },
  { key: 'remoteNetworkCidr', side: 'Remote', owner: 'the AWS side' },
] as const;

interface NetworkCidrFieldsProps {
  draft: VpnNetworkCidrs;
  insideIpVersion: InsideIpVersion;
  showErrors: boolean;
  onChange: (draft: VpnNetworkCidrs) => void;
}

/** The blocks on both sides that may use the connection. */
export function NetworkCidrFields({
  draft,
  insideIpVersion,
  showErrors,
  onChange,
}: NetworkCidrFieldsProps) {
  const errors = validateNetworkCidrs(draft, insideIpVersion);
  const family = insideIpVersion === 'ipv6' ? 'IPv6' : 'IPv4';
  return (
    <SpaceBetween size="l">
      {SIDES.map(({ key, side, owner }) => (
        <FormField
          key={key}
          label={<OptionalLabel text={`${side} ${family} network CIDR`} />}
          description={`The ${family} CIDR block on ${owner} that can use the tunnels. An empty field allows ${ANY_NETWORK[insideIpVersion]}.`}
          errorText={showErrors ? errors[key] : undefined}
        >
          <Input
            value={draft[key]}
            placeholder={ANY_NETWORK[insideIpVersion]}
            onChange={({ detail }) => onChange({ ...draft, [key]: detail.value })}
          />
        </FormField>
      ))}
    </SpaceBetween>
  );
}
