import Box from '@cloudscape-design/components/box';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../components/CopyableValue';
import { SubnetLink, VpcLink } from '../../vpc/components/network-links';
import { formatDetailDate, formatValue, MISSING_VALUE } from '../ec2-format';
import { LOAD_BALANCER_TYPE_LABELS, LoadBalancerStateIndicator } from './load-balancer-format';
import type { LoadBalancerSummary } from './load-balancer-types';

const DETAIL_COLUMNS = 3;

/** The "Details" key-value pairs of a load balancer, on the detail page and in the split panel. */
export function LoadBalancerDetails({ loadBalancer }: { loadBalancer: LoadBalancerSummary }) {
  return (
    <KeyValuePairs
      columns={DETAIL_COLUMNS}
      items={[
        {
          label: 'Load balancer type',
          value: LOAD_BALANCER_TYPE_LABELS[loadBalancer.type],
        },
        {
          label: 'Status',
          value:
            loadBalancer.type === 'classic' ? (
              MISSING_VALUE
            ) : (
              <LoadBalancerStateIndicator state={loadBalancer.state} />
            ),
        },
        { label: 'Scheme', value: formatValue(loadBalancer.scheme) },
        {
          label: 'Load balancer IP address type',
          value: formatValue(loadBalancer.ipAddressType),
        },
        { label: 'VPC', value: <VpcLink vpcId={loadBalancer.vpcId} /> },
        {
          label: 'Availability Zones',
          value:
            loadBalancer.availabilityZones.length === 0
              ? MISSING_VALUE
              : loadBalancer.availabilityZones.map((zone) => (
                  <Box key={`${zone.zoneName}-${zone.subnetId ?? ''}`}>
                    {zone.subnetId ? (
                      <>
                        <SubnetLink subnetId={zone.subnetId} /> {zone.zoneName}
                      </>
                    ) : (
                      zone.zoneName
                    )}
                  </Box>
                )),
        },
        { label: 'Hosted zone', value: formatValue(loadBalancer.hostedZoneId) },
        {
          label: 'Date created',
          value: loadBalancer.createdTime
            ? formatDetailDate(loadBalancer.createdTime)
            : MISSING_VALUE,
        },
        {
          label: 'Load balancer ARN',
          value: loadBalancer.arn ? (
            <CopyableValue label="Load balancer ARN" value={loadBalancer.arn} />
          ) : (
            MISSING_VALUE
          ),
        },
        {
          // Plain text: the Application and Classic DNS name is an emulator-internal address
          label: 'DNS name',
          value: loadBalancer.dnsName ? (
            <CopyableValue label="DNS name" value={loadBalancer.dnsName} />
          ) : (
            MISSING_VALUE
          ),
        },
      ]}
    />
  );
}
