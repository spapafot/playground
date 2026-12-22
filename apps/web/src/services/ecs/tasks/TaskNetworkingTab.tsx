import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { ec2Paths } from '../../ec2/ec2-paths';
import { useNetworkInterface } from '../../ec2/network-interfaces/network-interfaces-queries';
import { vpcPaths } from '../../vpc/vpc-paths';
import type { ContainerPortMapping, TaskDetail, TaskNetwork } from '../clusters/clusters-types';

interface PortMappingRow extends ContainerPortMapping {
  id: string;
  containerName: string;
}

function toPortMappingRows(task: TaskDetail): PortMappingRow[] {
  return task.containers.flatMap((container) =>
    container.portMappings.map((mapping, index) => ({
      ...mapping,
      id: `${container.name}/${index}`,
      containerName: container.name,
    })),
  );
}

function CopyableOrEmpty({ label, value }: { label: string; value: string | null }) {
  return value ? <CopyableValue label={label} value={value} /> : <>{EMPTY_VALUE}</>;
}

/**
 * The task's network interface. EC2 knows its VPC, security groups and public address; the
 * interface goes with the task, so a stopped task only shows what ECS keeps.
 */
function NetworkInterfaceSection({
  network,
  networkInterfaceId,
}: {
  network: TaskNetwork;
  networkInterfaceId: string;
}) {
  const { data, error, refetch } = useNetworkInterface(networkInterfaceId);
  const isGone = isNotFound(error);

  return (
    <SpaceBetween size="l">
      {error && !isGone && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="network interface"
          onRetry={() => void refetch()}
        />
      )}
      {data?.publicIp && (
        <Alert type="info">
          The emulator does not route traffic to the public IP address. To open the containers of
          this task, put a load balancer in front of its service.
        </Alert>
      )}
      <Container header={<Header variant="h2">Network configuration</Header>}>
        <KeyValuePairs
          columns={3}
          items={[
            {
              label: 'ENI ID',
              value: isGone ? (
                networkInterfaceId
              ) : (
                <RouterLink href={ec2Paths.networkInterface(networkInterfaceId)}>
                  {networkInterfaceId}
                </RouterLink>
              ),
            },
            {
              label: 'Subnet ID',
              value: network.subnetId ? (
                <RouterLink href={vpcPaths.subnet(network.subnetId)}>{network.subnetId}</RouterLink>
              ) : (
                EMPTY_VALUE
              ),
            },
            {
              label: 'VPC ID',
              value: data?.vpcId ? (
                <RouterLink href={vpcPaths.vpc(data.vpcId)}>{data.vpcId}</RouterLink>
              ) : (
                EMPTY_VALUE
              ),
            },
            {
              label: 'Private IP',
              value: <CopyableOrEmpty label="Private IP" value={network.privateIpv4Address} />,
            },
            {
              label: 'Public IP',
              value: <CopyableOrEmpty label="Public IP" value={data?.publicIp ?? null} />,
            },
            {
              label: 'MAC address',
              value: network.macAddress ?? data?.macAddress ?? EMPTY_VALUE,
            },
            {
              label: 'Security groups',
              value:
                data && data.groups.length > 0 ? (
                  <SpaceBetween size="xxxs">
                    {data.groups.map(({ groupId, groupName }) => (
                      <RouterLink key={groupId} href={ec2Paths.securityGroup(groupId)}>
                        {`${groupId} (${groupName})`}
                      </RouterLink>
                    ))}
                  </SpaceBetween>
                ) : (
                  EMPTY_VALUE
                ),
            },
          ]}
        />
      </Container>
    </SpaceBetween>
  );
}

/** The task page's Networking tab, built without a capture. */
export function TaskNetworkingTab({ task }: { task: TaskDetail }) {
  const { network } = task;
  const portMappings = toPortMappingRows(task);
  return (
    <SpaceBetween size="l">
      {network?.networkInterfaceId ? (
        <NetworkInterfaceSection
          network={network}
          networkInterfaceId={network.networkInterfaceId}
        />
      ) : (
        <Container header={<Header variant="h2">Network configuration</Header>}>
          <Box color="text-body-secondary">The task has no network interface.</Box>
        </Container>
      )}
      <Table<PortMappingRow>
        items={portMappings}
        trackBy="id"
        header={
          <Header counter={`(${portMappings.length})`} info={<InfoLink topic="Port mappings" />}>
            Port mappings
          </Header>
        }
        columnDefinitions={[
          {
            id: 'container',
            header: 'Container name',
            cell: (row) => row.containerName,
            isRowHeader: true,
          },
          {
            id: 'port',
            header: 'Container port',
            cell: (row) => row.containerPort ?? EMPTY_VALUE,
          },
          { id: 'protocol', header: 'Protocol', cell: (row) => row.protocol.toUpperCase() },
          { id: 'name', header: 'Port name', cell: (row) => row.name ?? EMPTY_VALUE },
          {
            id: 'appProtocol',
            header: 'App protocol',
            cell: (row) => row.appProtocol?.toUpperCase() ?? EMPTY_VALUE,
          },
        ]}
        empty={<EmptyState title="No port mappings" description="No container maps a port." />}
      />
    </SpaceBetween>
  );
}
