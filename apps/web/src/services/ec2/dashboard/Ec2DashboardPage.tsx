import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import Table from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import './dashboard.css';
import { VpcLink } from '../../vpc/components/network-links';
import { capacityReservationPaths } from '../capacity-reservations/capacity-reservations-paths';
import { dedicatedHostPaths } from '../dedicated-hosts/dedicated-hosts-paths';
import { formatValue } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { INSTANCE_STATE_FILTER_KEY } from '../instances/instance-columns';
import { filteredListPath } from '../instances/url-filter-query';
import { REGION_NAME } from '../settings/settings-format';
import { settingsPath, type SettingsTab } from '../settings/settings-paths';
import { useAvailabilityZones } from '../shared/network-queries';
import { useAccountAttributes, useResourceCounts } from './dashboard-queries';
import type { ResourceCounts } from './dashboard-types';
import { InstanceAlarmsContainer } from './InstanceAlarmsContainer';

const RUNNING_INSTANCES_PATH = filteredListPath(ec2Paths.instances, {
  [INSTANCE_STATE_FILTER_KEY]: 'running',
});

/** The captured counters in their order. */
const COUNTERS: ReadonlyArray<{ key: keyof ResourceCounts; label: string; href: string }> = [
  { key: 'runningInstances', label: 'Instances (running)', href: RUNNING_INSTANCES_PATH },
  { key: 'autoScalingGroups', label: 'Auto Scaling Groups', href: ec2Paths.autoScalingGroups },
  {
    key: 'capacityReservations',
    label: 'Capacity Reservations',
    href: capacityReservationPaths.list,
  },
  { key: 'dedicatedHosts', label: 'Dedicated Hosts', href: dedicatedHostPaths.list },
  { key: 'elasticIps', label: 'Elastic IPs', href: ec2Paths.elasticIps },
  { key: 'instances', label: 'Instances', href: ec2Paths.instances },
  { key: 'keyPairs', label: 'Key pairs', href: ec2Paths.keyPairs },
  { key: 'loadBalancers', label: 'Load balancers', href: ec2Paths.loadBalancers },
  { key: 'placementGroups', label: 'Placement groups', href: ec2Paths.placementGroups },
  { key: 'securityGroups', label: 'Security groups', href: ec2Paths.securityGroups },
  { key: 'snapshots', label: 'Snapshots', href: ec2Paths.snapshots },
  { key: 'volumes', label: 'Volumes', href: ec2Paths.volumes },
];

/** The Settings tabs of the console's list; its console preferences are left out. */
const SETTINGS_LINKS: ReadonlyArray<{ label: string; tab: SettingsTab }> = [
  { label: 'Data protection and security', tab: 'data-protection' },
  { label: 'Allowed AMIs', tab: 'allowed-images' },
  { label: 'Managed resources', tab: 'managed-resources' },
  { label: 'Zones', tab: 'zones' },
  { label: 'EC2 Serial Console', tab: 'serial-console' },
  { label: 'Default credit specification', tab: 'credit-specification' },
];

function ResourcesContainer() {
  const counts = useResourceCounts();
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh resources"
              loading={counts.isFetching}
              onClick={() => void counts.refetch()}
            />
          }
        >
          Resources
        </Header>
      }
    >
      {counts.error ? (
        <ResourceErrorAlert
          error={counts.error}
          resourceLabel="resources"
          onRetry={() => void counts.refetch()}
        />
      ) : (
        <SpaceBetween size="s">
          <Box>You are using the following Amazon EC2 resources in the {REGION_NAME} Region:</Box>
          <Grid
            disableGutters
            gridDefinition={COUNTERS.map(() => ({ colspan: { default: 12, xxs: 6, xs: 4 } }))}
          >
            {COUNTERS.map((counter) => (
              <Box key={counter.key} margin={{ horizontal: 'xxs', vertical: 'xxxs' }}>
                <RouterLink href={counter.href}>
                  <span className="playground-ec2-dashboard-counter">
                    {counter.label}
                    <Box float="right" color="inherit">
                      {counts.data ? counts.data[counter.key] : <Spinner />}
                    </Box>
                  </span>
                </RouterLink>
              </Box>
            ))}
          </Grid>
        </SpaceBetween>
      )}
    </Container>
  );
}

function LaunchInstanceContainer() {
  const navigate = useNavigate();
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="To get started, launch an Amazon EC2 instance, which is a virtual server in the cloud."
        >
          Launch instance
        </Header>
      }
      footer={`Note: Your instances will launch in the ${REGION_NAME} Region`}
    >
      <Button variant="primary" onClick={() => navigate(ec2Paths.launchInstance())}>
        Launch instance
      </Button>
    </Container>
  );
}

function ZonesTable() {
  const zones = useAvailabilityZones();
  return (
    <Table
      variant="container"
      header={<Header variant="h2">Zones</Header>}
      items={zones.data ?? []}
      loading={zones.isPending}
      loadingText="Loading zones"
      trackBy="zoneName"
      columnDefinitions={[
        { id: 'zoneName', header: 'Zone name', cell: (zone) => zone.zoneName, isRowHeader: true },
        { id: 'zoneId', header: 'Zone ID', cell: (zone) => formatValue(zone.zoneId) },
      ]}
      empty={
        zones.error ? (
          <ResourceErrorAlert
            error={zones.error}
            resourceLabel="zones"
            onRetry={() => void zones.refetch()}
          />
        ) : (
          <Box textAlign="center" color="inherit">
            <b>No zones</b>
          </Box>
        )
      }
      footer={<RouterLink href={settingsPath('zones')}>Enable additional Zones</RouterLink>}
    />
  );
}

function AccountAttributesContainer() {
  const attributes = useAccountAttributes();
  let defaultVpc = <Spinner />;
  if (attributes.error) {
    defaultVpc = (
      <ResourceErrorAlert
        error={attributes.error}
        resourceLabel="account attributes"
        onRetry={() => void attributes.refetch()}
      />
    );
  } else if (attributes.data) {
    defaultVpc = (
      <Box>
        <VpcLink vpcId={attributes.data.defaultVpcId} />
      </Box>
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button
              iconName="refresh"
              ariaLabel="Refresh account attributes"
              loading={attributes.isFetching}
              onClick={() => void attributes.refetch()}
            />
          }
        >
          Account attributes
        </Header>
      }
    >
      <SpaceBetween size="xs">
        <div>
          <Box variant="h4">Default VPC</Box>
          {defaultVpc}
        </div>
        <SpaceBetween size="xxs">
          <Box variant="h4">Settings</Box>
          {SETTINGS_LINKS.map(({ label, tab }) => (
            <div key={tab}>
              <RouterLink href={settingsPath(tab)}>{label}</RouterLink>
            </div>
          ))}
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}

/**
 * The EC2 Dashboard with the widgets the emulator can fill, in the captured 8 + 4 column
 * layout (docs/screens/ec2-launch-templates.md).
 */
export function Ec2DashboardPage() {
  return (
    <Grid gridDefinition={[{ colspan: { default: 12, s: 8 } }, { colspan: { default: 12, s: 4 } }]}>
      <SpaceBetween size="l">
        <ResourcesContainer />
        <Grid
          gridDefinition={[
            { colspan: { default: 12, xs: 6 } },
            { colspan: { default: 12, xs: 6 } },
          ]}
        >
          <SpaceBetween size="l">
            <LaunchInstanceContainer />
            <InstanceAlarmsContainer />
          </SpaceBetween>
          <ZonesTable />
        </Grid>
      </SpaceBetween>
      <AccountAttributesContainer />
    </Grid>
  );
}
