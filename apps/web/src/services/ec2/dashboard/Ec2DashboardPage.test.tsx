import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../test/test-utils';
import { cloudwatchApiUrls, createAlarm } from '../../cloudwatch/cloudwatch-test-data';
import { ec2Paths } from '../ec2-paths';
import type { ResourceCounts } from './dashboard-types';
// Loaded before the test that opens it, because it can take longer than a query waits under load
import '../launch/LaunchInstancePage';

const DASHBOARD_URL = '/api/ec2/dashboard';
const ACCOUNT_ATTRIBUTES_URL = '/api/ec2/dashboard/account-attributes';
const ZONES_URL = '/api/ec2/network/availability-zones';

const COUNTS: ResourceCounts = {
  runningInstances: 2,
  instances: 3,
  autoScalingGroups: 1,
  capacityReservations: 11,
  dedicatedHosts: 12,
  elasticIps: 4,
  keyPairs: 5,
  loadBalancers: 6,
  placementGroups: 7,
  securityGroups: 8,
  snapshots: 9,
  volumes: 10,
};

function zone(zoneName: string, zoneId: string) {
  return { zoneName, zoneId, zoneType: 'availability-zone', state: 'available', regionName: null };
}

function mockDashboardApi(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [DASHBOARD_URL]: { body: { resourceCounts: COUNTS } },
    [ACCOUNT_ATTRIBUTES_URL]: {
      body: { accountAttributes: { defaultVpcId: 'vpc-00000000000000001' } },
    },
    [ZONES_URL]: {
      body: {
        availabilityZones: [zone('us-east-1a', 'use1-az1'), zone('us-east-1b', 'use1-az2')],
      },
    },
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    ...overrides,
  });
}

describe('Ec2DashboardPage', () => {
  describe('Resources', () => {
    it('should show each counter as a link to its list', async () => {
      // Arrange
      mockDashboardApi();

      // Act
      renderApp(ec2Paths.dashboard);

      // Assert
      // The console filters the list by state; Playground presets the same filter from the URL
      expect(await screen.findByRole('link', { name: 'Instances (running) 2' })).toHaveAttribute(
        'href',
        '/ec2/instances?state=running',
      );
      expect(screen.getByRole('link', { name: 'Instances 3' })).toHaveAttribute(
        'href',
        ec2Paths.instances,
      );
      expect(screen.getByRole('link', { name: 'Auto Scaling Groups 1' })).toHaveAttribute(
        'href',
        ec2Paths.autoScalingGroups,
      );
      expect(screen.getByRole('link', { name: 'Elastic IPs 4' })).toHaveAttribute(
        'href',
        ec2Paths.elasticIps,
      );
      expect(screen.getByRole('link', { name: 'Instances 3' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Key pairs 5' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Load balancers 6' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Placement groups 7' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Security groups 8' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Snapshots 9' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Volumes 10' })).toHaveAttribute(
        'href',
        ec2Paths.volumes,
      );
      expect(
        screen.getByText(
          'You are using the following Amazon EC2 resources in the US East (N. Virginia) Region:',
        ),
      ).toBeInTheDocument();
    });

    it('should link the counters of reserved capacity to their lists', async () => {
      // Arrange
      mockDashboardApi();

      // Act
      renderApp(ec2Paths.dashboard);

      // Assert
      expect(await screen.findByRole('link', { name: 'Capacity Reservations 11' })).toHaveAttribute(
        'href',
        '/ec2/capacity-reservations',
      );
      expect(screen.getByRole('link', { name: 'Dedicated Hosts 12' })).toHaveAttribute(
        'href',
        '/ec2/dedicated-hosts',
      );
    });

    it('should show the emulator message with Retry when the counts fail', async () => {
      // Arrange
      mockDashboardApi({
        [DASHBOARD_URL]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'No emulator') },
      });

      // Act
      renderApp(ec2Paths.dashboard);

      // Assert
      expect(await screen.findByText('Failed to load resources')).toBeInTheDocument();
      expect(screen.getByText('No emulator')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });
  });

  describe('Instance alarms', () => {
    const watching = (instanceId: string) => ({
      namespace: 'AWS/EC2',
      metricName: 'CPUUtilization',
      dimensions: [{ name: 'InstanceId', value: instanceId }],
    });

    it('should count the alarms on instances and link the instances in alarm', async () => {
      // Arrange
      mockDashboardApi({
        [cloudwatchApiUrls.alarms]: {
          body: {
            alarms: [
              createAlarm('cpu-high', { ...watching('i-1'), state: 'ALARM' }),
              createAlarm('cpu-low', { ...watching('i-1'), state: 'ALARM' }),
              createAlarm('cpu-ok', { ...watching('i-2'), state: 'OK' }),
              createAlarm('latency', { state: 'ALARM' }),
            ],
          },
        },
      });

      // Act
      renderApp(ec2Paths.dashboard);

      // Assert
      expect(await screen.findByRole('link', { name: 'i-1' })).toHaveAttribute(
        'href',
        ec2Paths.instance('i-1'),
      );
      expect(screen.getByText('In alarm').closest('div')?.parentElement).toHaveTextContent('2');
      expect(screen.queryByRole('link', { name: 'i-2' })).not.toBeInTheDocument();
    });

    it('should show why the alarms could not be loaded', async () => {
      // Arrange
      mockDashboardApi({
        [cloudwatchApiUrls.alarms]: { status: 501, body: errorBody('UNSUPPORTED', 'No alarms') },
      });

      // Act
      renderApp(ec2Paths.dashboard);

      // Assert
      expect(await screen.findByText('No alarms')).toBeInTheDocument();
    });
  });

  describe('Launch instance', () => {
    it('should open the launch form', async () => {
      // Arrange
      const user = userEvent.setup();
      mockDashboardApi({ '/api/ec2/instance-types': { body: { instanceTypes: [], counts: {} } } });
      renderApp(ec2Paths.dashboard);

      // Act
      await user.click(await screen.findByRole('button', { name: 'Launch instance' }));

      // Assert
      expect(await screen.findByRole('heading', { name: /Launch an instance/ })).toBeVisible();
    });

    it('should show the captured texts with the emulator Region', async () => {
      // Arrange
      mockDashboardApi();

      // Act
      renderApp(ec2Paths.dashboard);

      // Assert
      expect(
        await screen.findByText(
          'To get started, launch an Amazon EC2 instance, which is a virtual server in the cloud.',
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText('Note: Your instances will launch in the US East (N. Virginia) Region'),
      ).toBeInTheDocument();
    });
  });

  describe('Zones', () => {
    it('should list each Availability Zone with its zone ID', async () => {
      // Arrange
      mockDashboardApi();

      // Act
      renderApp(ec2Paths.dashboard);

      // Assert
      const table = (await screen.findByText('use1-az2')).closest('table');
      if (!table) throw new Error('No zones table');
      expect(within(table).getByRole('columnheader', { name: 'Zone name' })).toBeInTheDocument();
      expect(within(table).getByRole('columnheader', { name: 'Zone ID' })).toBeInTheDocument();
      expect(within(table).getByText('us-east-1a')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Enable additional Zones' })).toHaveAttribute(
        'href',
        '/ec2/settings?tab=zones',
      );
    });
  });

  describe('Account attributes', () => {
    it('should show the default VPC and link each Settings entry to its tab', async () => {
      // Arrange
      mockDashboardApi();

      // Act
      renderApp(ec2Paths.dashboard);

      // Assert
      expect(await screen.findByRole('link', { name: 'vpc-00000000000000001' })).toHaveAttribute(
        'href',
        '/vpc/vpcs/vpc-00000000000000001',
      );
      expect(screen.getByRole('heading', { name: 'Default VPC' })).toBeInTheDocument();
      for (const [label, tab] of [
        ['Data protection and security', 'data-protection'],
        ['Allowed AMIs', 'allowed-images'],
        ['Managed resources', 'managed-resources'],
        ['Zones', 'zones'],
        ['EC2 Serial Console', 'serial-console'],
        ['Default credit specification', 'credit-specification'],
      ]) {
        expect(screen.getByRole('link', { name: label })).toHaveAttribute(
          'href',
          `/ec2/settings?tab=${tab}`,
        );
      }
    });

    it('should show "-" when the Region has no default VPC', async () => {
      // Arrange
      mockDashboardApi({
        [ACCOUNT_ATTRIBUTES_URL]: { body: { accountAttributes: { defaultVpcId: null } } },
      });

      // Act
      renderApp(ec2Paths.dashboard);

      // Assert
      const heading = await screen.findByRole('heading', { name: 'Default VPC' });
      expect(await within(heading.parentElement ?? heading).findByText('-')).toBeInTheDocument();
    });
  });
});
