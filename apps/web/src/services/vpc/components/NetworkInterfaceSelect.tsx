import type { NetworkInterfaceSummary } from '../../ec2/network-interfaces/network-interface-types';
import { useNetworkInterfaces } from '../../ec2/network-interfaces/network-interfaces-queries';
import { formatIdWithName } from '../vpc-format';
import { LookupSelect } from './LookupSelect';

/** What Traffic Mirroring takes: not the interfaces of NAT gateways, endpoints and the like. */
const PLAIN_INTERFACE = 'interface';

interface NetworkInterfaceSelectProps {
  controlId: string;
  selectedId: string | null;
  invalid: boolean;
  onChange: (networkInterfaceId: string) => void;
  /** Why an interface cannot be chosen. */
  getDisabledReason?: (networkInterface: NetworkInterfaceSummary) => string | undefined;
}

/** A picker over the network interfaces of the type "interface", with their address. */
export function NetworkInterfaceSelect({
  controlId,
  selectedId,
  invalid,
  onChange,
  getDisabledReason,
}: NetworkInterfaceSelectProps) {
  const networkInterfaces = useNetworkInterfaces();
  const options = (networkInterfaces.data ?? [])
    .filter(({ interfaceType }) => interfaceType === PLAIN_INTERFACE)
    .map((networkInterface) => {
      const disabledReason = getDisabledReason?.(networkInterface);
      return {
        value: networkInterface.networkInterfaceId,
        label: formatIdWithName(networkInterface.networkInterfaceId, networkInterface.name),
        description: networkInterface.privateIpAddress ?? undefined,
        disabled: disabledReason !== undefined,
        disabledReason,
      };
    });
  return (
    <LookupSelect
      controlId={controlId}
      lookup={networkInterfaces}
      options={options}
      selectedValue={selectedId}
      onChange={onChange}
      resourceLabel="network interfaces"
      placeholder="Select a network interface"
      invalid={invalid}
    />
  );
}
