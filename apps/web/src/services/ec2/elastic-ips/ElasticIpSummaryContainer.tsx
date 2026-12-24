import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatDetailDate, formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import type { ElasticIpSummary } from './elastic-ip-types';
import { ReverseDnsRecord } from './ReverseDnsRecord';

const SUMMARY_COLUMNS = 4;

/** "Public IP" for every address the emulator allocates (convention). */
export function addressTypeLabel(address: ElasticIpSummary): string {
  return address.domain === 'vpc' ? 'Public IP' : formatValue(address.domain);
}

/** The Summary of an Elastic IP address, on the detail page and in the list's split panel. */
export function ElasticIpSummaryContainer({ address }: { address: ElasticIpSummary }) {
  return (
    <Container header={<Header variant="h2">Summary</Header>}>
      <KeyValuePairs
        columns={SUMMARY_COLUMNS}
        items={[
          {
            label: 'Allocated IPv4 address',
            value: <CopyableValue label="Allocated IPv4 address" value={address.publicIp} />,
          },
          { label: 'Type', value: addressTypeLabel(address) },
          {
            label: 'Allocation ID',
            value: <CopyableValue label="Allocation ID" value={address.allocationId} />,
          },
          { label: 'Reverse DNS record', value: <ReverseDnsRecord address={address} /> },
          { label: 'Association ID', value: formatValue(address.associationId) },
          { label: 'Scope', value: address.domain === 'vpc' ? 'VPC' : formatValue(address.domain) },
          {
            label: 'Associated instance ID',
            value: address.instanceId ? (
              <RouterLink href={ec2Paths.instance(address.instanceId)}>
                {address.instanceId}
              </RouterLink>
            ) : (
              MISSING_VALUE
            ),
          },
          { label: 'Private IP address', value: formatValue(address.privateIpAddress) },
          {
            label: 'Network interface ID',
            value: address.networkInterfaceId ? (
              <RouterLink href={ec2Paths.networkInterface(address.networkInterfaceId)}>
                {address.networkInterfaceId}
              </RouterLink>
            ) : (
              MISSING_VALUE
            ),
          },
          {
            label: 'Network interface owner account ID',
            value: formatValue(address.networkInterfaceOwnerId),
          },
          { label: 'Address pool', value: formatValue(address.publicIpv4Pool) },
          { label: 'Network border group', value: formatValue(address.networkBorderGroup) },
          {
            label: 'Transfer status',
            value: <Ec2StateIndicator state={address.transfer?.status} />,
          },
          { label: 'Transfer account ID', value: formatValue(address.transfer?.accountId) },
          {
            label: 'Transfer offer expiration',
            value: formatDetailDate(address.transfer?.expiresAt),
          },
        ]}
      />
    </Container>
  );
}
