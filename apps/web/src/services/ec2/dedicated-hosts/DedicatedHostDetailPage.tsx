import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { TagsTable } from '../../../components/TagsTable';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatDetailDate, formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { enabledLabel, vcpuUtilizationText } from './dedicated-host-rules';
import type { DedicatedHost } from './dedicated-host-types';
import { dedicatedHostPaths } from './dedicated-hosts-paths';
import { useDedicatedHost } from './dedicated-hosts-queries';
import { useHostActions } from './use-host-actions';

const SUMMARY_COLUMNS = 4;

function HostSummary({ host }: { host: DedicatedHost }) {
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={SUMMARY_COLUMNS}
        items={[
          { label: 'Host ID', value: <CopyableValue label="Host ID" value={host.hostId} /> },
          { label: 'State', value: <Ec2StateIndicator state={host.state} /> },
          { label: 'Availability Zone', value: formatValue(host.availabilityZone) },
          { label: 'Owner', value: formatValue(host.ownerId) },
          { label: 'Instance family', value: formatValue(host.instanceFamily) },
          {
            label: 'Instance type',
            value: host.instanceType ?? 'Every type of the instance family',
          },
          { label: 'vCPU utilization', value: formatValue(vcpuUtilizationText(host)) },
          { label: 'Total vCPUs', value: formatValue(host.totalVcpus) },
          { label: 'Physical cores', value: formatValue(host.physicalCores) },
          { label: 'Sockets', value: formatValue(host.sockets) },
          { label: 'Auto-placement', value: enabledLabel(host.autoPlacement) },
          { label: 'Host recovery', value: enabledLabel(host.hostRecovery) },
          { label: 'Host maintenance', value: enabledLabel(host.hostMaintenance) },
          { label: 'AMD SEV-SNP', value: enabledLabel(host.amdSevSnp) },
          { label: 'Allocation time', value: formatDetailDate(host.allocationTime) },
          { label: 'Release time', value: formatDetailDate(host.releaseTime) },
        ]}
      />
    </Container>
  );
}

function HostCapacity({ host }: { host: DedicatedHost }) {
  return (
    <SpaceBetween size="l">
      <Table
        items={host.capacity}
        trackBy="instanceType"
        header={
          <Header variant="h2" description="How many instances of each type still fit on the host.">
            Available capacity
          </Header>
        }
        columnDefinitions={[
          {
            id: 'type',
            header: 'Instance type',
            cell: (item) => item.instanceType,
            isRowHeader: true,
          },
          { id: 'available', header: 'Available', cell: (item) => item.available },
          { id: 'total', header: 'Total', cell: (item) => item.total },
        ]}
        empty={<EmptyState title="No capacity" description="The host has no capacity left." />}
      />
      <Table
        items={host.instances}
        trackBy="instanceId"
        header={
          <Header variant="h2" counter={`(${host.instances.length})`}>
            Instances
          </Header>
        }
        columnDefinitions={[
          {
            id: 'id',
            header: 'Instance ID',
            cell: (instance) => (
              <RouterLink href={ec2Paths.instance(instance.instanceId)}>
                {instance.instanceId}
              </RouterLink>
            ),
            isRowHeader: true,
          },
          {
            id: 'type',
            header: 'Instance type',
            cell: (instance) => formatValue(instance.instanceType),
          },
        ]}
        empty={<EmptyState title="No instances" description="No instance runs on this host." />}
      />
    </SpaceBetween>
  );
}

export function DedicatedHostDetailPage() {
  const { hostId = '' } = useParams();
  const { data: host, error, isPending, isFetching, refetch } = useDedicatedHost(hostId);
  const actions = useHostActions(host);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Dedicated Host not found"
        message={`The Dedicated Host ${hostId} does not exist in this Region.`}
        backHref={dedicatedHostPaths.list}
        backText="Back to Dedicated Hosts"
      />
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={<InfoLink topic="Dedicated Host" />}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                iconName="refresh"
                ariaLabel="Refresh Dedicated Host"
                loading={isFetching && !isPending}
                onClick={() => void refetch()}
              />
              <ButtonDropdown
                items={actions.items}
                onItemClick={({ detail }) => actions.open(detail.id)}
              >
                Actions
              </ButtonDropdown>
            </SpaceBetween>
          }
        >
          {hostId}
        </Header>
      }
    >
      {isPending && <LoadingState text="Loading Dedicated Host" />}
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="Dedicated Host"
          onRetry={() => void refetch()}
        />
      )}
      {host && (
        <SpaceBetween size="l">
          <HostSummary host={host} />
          <HostCapacity host={host} />
          <TagsTable
            tags={Object.fromEntries(host.tags.map((tag) => [tag.key, tag.value]))}
            actions={<Button onClick={() => actions.open('tags')}>Manage tags</Button>}
          />
        </SpaceBetween>
      )}
      {actions.modal}
    </ContentLayout>
  );
}
