import { useServiceLoadBalancers } from '../endpoint-services/endpoint-services-queries';
import { useEndpoints } from '../endpoints/endpoints-queries';
import { LookupSelect } from '../components/LookupSelect';
import { NetworkInterfaceSelect } from '../components/NetworkInterfaceSelect';
import { formatIdWithName } from '../vpc-format';
import type { MirrorTargetType } from './targets-api';

interface ResourceSelectProps {
  controlId: string;
  selectedId: string | null;
  invalid: boolean;
  onChange: (resourceId: string) => void;
}

function LoadBalancerSelect({ controlId, selectedId, invalid, onChange }: ResourceSelectProps) {
  const loadBalancers = useServiceLoadBalancers();
  return (
    <LookupSelect
      controlId={controlId}
      lookup={loadBalancers}
      options={(loadBalancers.data ?? [])
        .filter(({ type }) => type === 'network')
        .map(({ loadBalancerArn, name, vpcId }) => ({
          value: loadBalancerArn,
          label: name ?? loadBalancerArn,
          description: vpcId ?? undefined,
        }))}
      selectedValue={selectedId}
      onChange={onChange}
      resourceLabel="Network Load Balancers"
      placeholder="Select a Network Load Balancer"
      invalid={invalid}
    />
  );
}

function EndpointSelect({ controlId, selectedId, invalid, onChange }: ResourceSelectProps) {
  const endpoints = useEndpoints();
  return (
    <LookupSelect
      controlId={controlId}
      lookup={endpoints}
      options={(endpoints.data ?? [])
        .filter(({ endpointType }) => endpointType === 'GatewayLoadBalancer')
        .map(({ endpointId, name, vpcId }) => ({
          value: endpointId,
          label: formatIdWithName(endpointId, name),
          description: vpcId ?? undefined,
        }))}
      selectedValue={selectedId}
      onChange={onChange}
      resourceLabel="Gateway Load Balancer endpoints"
      placeholder="Select a Gateway Load Balancer endpoint"
      invalid={invalid}
    />
  );
}

/** The resources that one target type offers. */
export function TargetResourceSelect({
  targetType,
  ...select
}: ResourceSelectProps & { targetType: MirrorTargetType }) {
  switch (targetType) {
    case 'network-interface':
      return <NetworkInterfaceSelect {...select} />;
    case 'network-load-balancer':
      return <LoadBalancerSelect {...select} />;
    case 'gateway-load-balancer-endpoint':
      return <EndpointSelect {...select} />;
  }
}
