import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { RouterLink } from '../../../components/RouterLink';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatListDate, formatValue } from '../ec2-format';
import { enabledLabel, vcpuUtilization, vcpuUtilizationText } from './dedicated-host-rules';
import type { DedicatedHost } from './dedicated-host-types';
import { dedicatedHostPaths } from './dedicated-hosts-paths';
import { useDedicatedHosts } from './dedicated-hosts-queries';
import { useHostActions } from './use-host-actions';

function HostListActions({ selected }: { selected: DedicatedHost | undefined }) {
  const navigate = useNavigate();
  const actions = useHostActions(selected);
  return (
    <>
      <SpaceBetween direction="horizontal" size="xs">
        <ButtonDropdown items={actions.items} onItemClick={({ detail }) => actions.open(detail.id)}>
          Actions
        </ButtonDropdown>
        <Button variant="primary" onClick={() => navigate(dedicatedHostPaths.allocate)}>
          Allocate Dedicated Host
        </Button>
      </SpaceBetween>
      {actions.modal}
    </>
  );
}

/** By name, then the newest first. Released hosts stay listed, so unnamed ones go last. */
function compareNames(a: DedicatedHost, b: DedicatedHost): number {
  if (a.name && b.name) return a.name.localeCompare(b.name);
  if (a.name || b.name) return a.name ? -1 : 1;
  return (b.allocationTime ?? '').localeCompare(a.allocationTime ?? '');
}

export function DedicatedHostListPage() {
  const navigate = useNavigate();
  const hosts = useDedicatedHosts();

  return (
    <ResourceTable
      title="Dedicated Hosts"
      query={hosts}
      info={<InfoLink topic="Dedicated Hosts" />}
      isSelectable
      getKey={(host) => host.hostId}
      getName={(host) => host.hostId}
      getSearchTexts={(host) =>
        [
          host.name,
          host.hostId,
          host.availabilityZone,
          host.state,
          host.instanceFamily,
          host.instanceType,
          ...host.tags.flatMap((tag) => [tag.key, tag.value]),
        ].filter((text): text is string => Boolean(text))
      }
      emptyTitle="No Dedicated Hosts"
      emptyDescription="You do not have any Dedicated Hosts in this Region."
      emptyAction={
        <Button onClick={() => navigate(dedicatedHostPaths.allocate)}>
          Allocate Dedicated Host
        </Button>
      }
      renderActions={(selected) => <HostListActions selected={selected} />}
      columnDefinitions={[
        {
          id: 'name',
          header: 'Name',
          cell: (host) => formatValue(host.name),
          sortingComparator: compareNames,
          minWidth: 160,
        },
        {
          id: 'id',
          header: 'Host ID',
          cell: (host) => (
            <RouterLink href={dedicatedHostPaths.detail(host.hostId)}>{host.hostId}</RouterLink>
          ),
          sortingField: 'hostId',
          isRowHeader: true,
          minWidth: 210,
        },
        {
          id: 'zone',
          header: 'Availability Zone',
          cell: (host) => formatValue(host.availabilityZone),
          sortingField: 'availabilityZone',
          minWidth: 160,
        },
        {
          id: 'state',
          header: 'State',
          cell: (host) => <Ec2StateIndicator state={host.state} />,
          sortingField: 'state',
          minWidth: 120,
        },
        {
          id: 'utilization',
          header: 'vCPU utilization',
          cell: (host) => formatValue(vcpuUtilizationText(host)),
          sortingComparator: (a, b) => vcpuUtilization(a) - vcpuUtilization(b),
          minWidth: 150,
        },
        {
          id: 'family',
          header: 'Instance family',
          cell: (host) => formatValue(host.instanceFamily),
          sortingField: 'instanceFamily',
          minWidth: 140,
        },
        {
          id: 'instanceType',
          header: 'Instance type',
          cell: (host) => formatValue(host.instanceType),
          sortingField: 'instanceType',
          minWidth: 130,
        },
        {
          id: 'reservation',
          header: 'Host Reservation ID',
          cell: (host) => formatValue(host.hostReservationId),
          minWidth: 170,
        },
        {
          id: 'amdSevSnp',
          header: 'AMD SEV-SNP',
          cell: (host) => enabledLabel(host.amdSevSnp),
          minWidth: 130,
        },
        {
          id: 'owner',
          header: 'Owner',
          cell: (host) => formatValue(host.ownerId),
          minWidth: 130,
        },
        {
          id: 'autoPlacement',
          header: 'Auto-placement',
          cell: (host) => enabledLabel(host.autoPlacement),
          minWidth: 140,
        },
        {
          id: 'hostRecovery',
          header: 'Host recovery',
          cell: (host) => enabledLabel(host.hostRecovery),
          minWidth: 130,
        },
        {
          id: 'hostMaintenance',
          header: 'Host maintenance',
          cell: (host) => enabledLabel(host.hostMaintenance),
          minWidth: 150,
        },
        {
          id: 'allocationTime',
          header: 'Allocation time',
          cell: (host) => formatListDate(host.allocationTime),
          sortingField: 'allocationTime',
          minWidth: 200,
        },
        {
          id: 'releaseTime',
          header: 'Release time',
          cell: (host) => formatListDate(host.releaseTime),
          sortingField: 'releaseTime',
          minWidth: 200,
        },
        {
          id: 'cores',
          header: 'Physical cores',
          cell: (host) => formatValue(host.physicalCores),
          sortingField: 'physicalCores',
          minWidth: 130,
        },
        {
          id: 'sockets',
          header: 'Sockets',
          cell: (host) => formatValue(host.sockets),
          sortingField: 'sockets',
        },
        {
          id: 'vcpus',
          header: 'Total vCPUs',
          cell: (host) => formatValue(host.totalVcpus),
          sortingField: 'totalVcpus',
          minWidth: 120,
        },
      ]}
    />
  );
}
