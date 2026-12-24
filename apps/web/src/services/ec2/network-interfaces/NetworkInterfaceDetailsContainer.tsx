import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { SubnetLink, VpcLink } from '../../vpc/components/network-links';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { IDLE_TIMEOUT_FIELDS } from './idle-timeout-drafts';
import type { NetworkInterfaceSummary } from './network-interface-types';
import { publicHostnameTypeLabel } from './public-hostname-types';

const DETAILS_COLUMNS = 4;

function listOrMissing(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : MISSING_VALUE;
}

function enabledLabel(isEnabled: boolean): string {
  return isEnabled ? 'Enabled' : 'Disabled';
}

function yesNo(value: boolean): string {
  return value ? 'true' : 'false';
}

/** The "Details" of a network interface, on the detail page and in the list's split panel. */
export function NetworkInterfaceDetailsContainer({
  networkInterface,
}: {
  networkInterface: NetworkInterfaceSummary;
}) {
  const { attachment } = networkInterface;
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={DETAILS_COLUMNS}
        items={[
          {
            label: 'Network interface ID',
            value: (
              <CopyableValue
                label="Network interface ID"
                value={networkInterface.networkInterfaceId}
              />
            ),
          },
          { label: 'Description', value: formatValue(networkInterface.description) },
          { label: 'Interface type', value: formatValue(networkInterface.interfaceType) },
          {
            label: 'Status',
            value: networkInterface.status ? (
              <Ec2StateIndicator state={networkInterface.status} />
            ) : (
              MISSING_VALUE
            ),
          },
          { label: 'Subnet ID', value: <SubnetLink subnetId={networkInterface.subnetId} /> },
          { label: 'VPC ID', value: <VpcLink vpcId={networkInterface.vpcId} /> },
          { label: 'Availability Zone', value: formatValue(networkInterface.availabilityZone) },
          {
            label: 'Security groups',
            value:
              networkInterface.groups.length > 0 ? (
                <SpaceBetween size="xxs">
                  {networkInterface.groups.map((group) => (
                    <RouterLink key={group.groupId} href={ec2Paths.securityGroup(group.groupId)}>
                      {`${group.groupId} (${group.groupName})`}
                    </RouterLink>
                  ))}
                </SpaceBetween>
              ) : (
                MISSING_VALUE
              ),
          },
          {
            label: 'Instance ID',
            value: attachment?.instanceId ? (
              <RouterLink href={ec2Paths.instance(attachment.instanceId)}>
                {attachment.instanceId}
              </RouterLink>
            ) : (
              MISSING_VALUE
            ),
          },
          {
            label: 'Attachment status',
            value: attachment?.status ? (
              <Ec2StateIndicator state={attachment.status} />
            ) : (
              MISSING_VALUE
            ),
          },
          { label: 'Device index', value: formatValue(attachment?.deviceIndex) },
          {
            label: 'Delete on termination',
            value: attachment ? yesNo(attachment.deleteOnTermination) : MISSING_VALUE,
          },
          {
            label: 'ENA Express',
            value: attachment ? enabledLabel(attachment.enaExpress) : MISSING_VALUE,
          },
          {
            label: 'ENA Express UDP',
            value: attachment ? enabledLabel(attachment.enaExpressUdp) : MISSING_VALUE,
          },
          {
            label: 'ENA queues',
            value: attachment ? (attachment.enaQueueCount ?? 'Default') : MISSING_VALUE,
          },
          { label: 'Source/dest. check', value: yesNo(networkInterface.sourceDestCheck) },
          { label: 'MAC address', value: formatValue(networkInterface.macAddress) },
          {
            label: 'Primary private IPv4 address',
            value: formatValue(networkInterface.privateIpAddress),
          },
          { label: 'Private IPv4 DNS name', value: formatValue(networkInterface.privateDnsName) },
          {
            label: 'Secondary private IPv4 addresses',
            value: listOrMissing(networkInterface.secondaryPrivateIpAddresses),
          },
          { label: 'Public IPv4 address', value: formatValue(networkInterface.publicIp) },
          { label: 'Public IPv4 DNS name', value: formatValue(networkInterface.publicDnsName) },
          {
            label: 'Public hostname type',
            value: formatValue(publicHostnameTypeLabel(networkInterface.publicHostnameType)),
          },
          {
            label: 'Elastic IP address allocation ID',
            value: networkInterface.allocationId ? (
              <RouterLink href={ec2Paths.elasticIp(networkInterface.allocationId)}>
                {networkInterface.allocationId}
              </RouterLink>
            ) : (
              MISSING_VALUE
            ),
          },
          { label: 'IPv6 addresses', value: listOrMissing(networkInterface.ipv6Addresses) },
          { label: 'IPv4 prefixes', value: listOrMissing(networkInterface.ipv4Prefixes) },
          { label: 'IPv6 prefixes', value: listOrMissing(networkInterface.ipv6Prefixes) },
          ...IDLE_TIMEOUT_FIELDS.map(({ key, label }) => {
            const seconds = networkInterface.idleTimeouts[key];
            return { label, value: seconds === null ? 'Default' : `${seconds} seconds` };
          }),
          { label: 'Owner ID', value: formatValue(networkInterface.ownerId) },
          { label: 'Requester-managed', value: yesNo(networkInterface.requesterManaged) },
        ]}
      />
    </Container>
  );
}
