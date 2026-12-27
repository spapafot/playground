import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cloudwatchApiUrls, createAlarm } from '../../cloudwatch/cloudwatch-test-data';
import { ec2Paths } from '../ec2-paths';
import {
  createInstanceDetail,
  createInstanceType,
  INSTANCE_ID,
  instancesApiUrls,
  instanceTypesBody,
} from './instances-test-data';

type User = ReturnType<typeof userEvent.setup>;

function menuButton(name: string): HTMLElement {
  const button = screen
    .getAllByRole('button', { name })
    .find((candidate) => candidate.hasAttribute('aria-haspopup'));
  if (!button) throw new Error(`No ${name} menu`);
  return button;
}

/** Expandable groups cannot open in jsdom, so the actions are found through the filter. */
async function chooseAction(user: User, text: string): Promise<void> {
  await user.click(menuButton('Actions'));
  await user.type(screen.getByRole('combobox', { name: 'Filter actions' }), text);
  await user.click(screen.getByRole('menuitem', { name: new RegExp(text) }));
}

describe('InstanceDetailPage', () => {
  it('should show the summary with the instance values', async () => {
    // Arrange
    mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
    });

    // Act
    renderApp(ec2Paths.instance(INSTANCE_ID));

    // Assert
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: `Instance summary for ${INSTANCE_ID} (web)`,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('54.0.0.32 [Public IP]')).toBeInTheDocument();
    expect(screen.getByText(`IP name: ip-172-31-0-5.ec2.internal`)).toBeInTheDocument();
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(
      screen.getByText(`arn:aws:ec2:us-east-1:000000000000:instance/${INSTANCE_ID}`),
    ).toBeInTheDocument();
    expect(screen.getByText('al2023-ami-2023.6.20241121.0-kernel-6.1-x86_64')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Monitoring' })).toBeInTheDocument();
  });

  it('should show the bandwidth, prefix and ENA settings on the Networking tab', async () => {
    // Arrange
    const user = userEvent.setup();
    const detail = createInstanceDetail({ bandwidthWeighting: 'ebs-1' });
    const instance = {
      ...detail,
      networkInterfaces: detail.networkInterfaces.map((networkInterface) => ({
        ...networkInterface,
        ipv6Prefixes: ['2001:db8:1:1::/80'],
        enaExpress: true,
        enaQueueCount: 4,
      })),
    };
    mockApi({ [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance } } });
    renderApp(ec2Paths.instance(INSTANCE_ID));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Networking' }));

    // Assert
    const prefix = await screen.findByRole('cell', { name: '2001:db8:1:1::/80' });
    expect(await screen.findByText('Instance bandwidth configuration')).toBeInTheDocument();
    expect(screen.getByText('EBS')).toBeInTheDocument();
    const cells = [...(prefix.closest('tr')?.querySelectorAll('td, th') ?? [])];
    expect(cells.slice(-5).map((cell) => cell.textContent)).toEqual([
      '-',
      '2001:db8:1:1::/80',
      'Enabled',
      'Disabled',
      '4',
    ]);
  });

  it('should link the VPC and subnet IDs of the summary to the VPC pages', async () => {
    // Arrange
    const instance = createInstanceDetail();
    mockApi({ [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance } } });

    // Act
    renderApp(ec2Paths.instance(INSTANCE_ID));

    // Assert
    const [vpcLink] = await screen.findAllByRole('link', { name: instance.vpcId ?? '' });
    expect(vpcLink).toHaveAttribute('href', `/vpc/vpcs/${instance.vpcId}`);
    const [subnetLink] = screen.getAllByRole('link', { name: instance.subnetId ?? '' });
    expect(subnetLink).toHaveAttribute('href', `/vpc/subnets/${instance.subnetId}`);
    expect(screen.getAllByRole('button', { name: 'Copy VPC ID' }).length).toBeGreaterThan(0);
  });

  it('should show the not found state for an unknown instance', async () => {
    // Arrange
    mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: {
        status: 404,
        body: errorBody('InvalidInstanceID.NotFound', 'Not found'),
      },
    });

    // Act
    renderApp(ec2Paths.instance(INSTANCE_ID));

    // Assert
    expect(await screen.findByText('Instance not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Instances' })).toHaveAttribute(
      'href',
      ec2Paths.instances,
    );
  });

  it('should show the status checks in the console words', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: {
        body: {
          instance: createInstanceDetail({
            statusChecks: { systemStatus: 'ok', instanceStatus: 'initializing' },
          }),
        },
      },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Status and alarms' }));

    // Assert
    expect(screen.getByText('System reachability check passed')).toBeInTheDocument();
    expect(screen.getByText('Initializing')).toBeInTheDocument();
  });

  it('should list the alarms on metrics of the instance in the Status and alarms tab', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
      [cloudwatchApiUrls.alarms]: {
        body: {
          alarms: [
            createAlarm('cpu-high', {
              state: 'ALARM',
              dimensions: [{ name: 'InstanceId', value: INSTANCE_ID }],
            }),
            createAlarm('cpu-elsewhere', { dimensions: [{ name: 'InstanceId', value: 'i-2' }] }),
          ],
        },
      },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Status and alarms' }));

    // Assert
    const row = (await screen.findByRole('link', { name: 'cpu-high' })).closest('tr');
    expect(row).toHaveTextContent('In alarm');
    expect(screen.queryByText('cpu-elsewhere')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage CloudWatch alarms' })).toHaveAttribute(
      'href',
      ec2Paths.manageInstanceAlarms(INSTANCE_ID),
    );
  });

  it('should list the inbound and outbound rules of the instance groups', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
      [instancesApiUrls.setting(INSTANCE_ID, 'security-group-rules')]: {
        body: {
          securityGroupRules: [
            {
              securityGroupRuleId: 'sgr-0000000000000000e',
              groupId: 'sg-0000000000000000d',
              name: null,
              isEgress: false,
              ipProtocol: 'tcp',
              fromPort: 22,
              toPort: 22,
              cidrIpv4: '0.0.0.0/0',
              cidrIpv6: null,
              prefixListId: null,
              referencedGroupId: null,
              description: 'SSH',
            },
          ],
        },
      },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Security' }));

    // Assert
    const inbound = within(await screen.findByRole('table', { name: 'Inbound rules' }));
    expect(await inbound.findByText('sgr-0000000000000000e')).toBeInTheDocument();
    expect(inbound.getByText('TCP')).toBeInTheDocument();
    expect(inbound.getByText('0.0.0.0/0')).toBeInTheDocument();
    expect(screen.getByText('No outbound rules')).toBeInTheDocument();
  });

  it('should turn on termination protection', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
      [`PUT ${instancesApiUrls.setting(INSTANCE_ID, 'termination-protection')}`]: { status: 204 },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));
    await screen.findByRole('heading', { level: 1, name: /Instance summary/ });
    await chooseAction(user, 'Change termination protection');
    const dialog = await screen.findByRole('dialog', { name: 'Change termination protection' });

    // Act
    await user.click(within(dialog).getByRole('checkbox', { name: /Enable/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated termination protection for ${INSTANCE_ID}`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(
        fetchMock,
        'PUT',
        instancesApiUrls.setting(INSTANCE_ID, 'termination-protection'),
      ),
    ).toEqual([{ enabled: true }]);
  });

  it('should offer only the instance types of its zone and architecture when changing the type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: {
        body: { instance: createInstanceDetail({ state: 'stopped', statusChecks: null }) },
      },
      [instancesApiUrls.instanceTypes]: {
        body: instanceTypesBody([
          createInstanceType('t3.micro'),
          createInstanceType('t3.small', { vcpus: 2, memoryGiB: 2 }),
          createInstanceType('t3.zonal', { availabilityZones: ['us-east-1c'] }),
          createInstanceType('t4g.small', { architecture: 'arm64' }),
          createInstanceType('t2.small', { architecture: 'i386, x86_64' }),
        ]),
      },
      [`PUT ${instancesApiUrls.setting(INSTANCE_ID, 'instance-type')}`]: { status: 204 },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));
    await screen.findByRole('heading', { level: 1, name: /Instance summary/ });
    await chooseAction(user, 'Change instance type');
    const dialog = await screen.findByRole('dialog', { name: 'Change instance type' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: /New instance type/ }));
    expect(await within(dialog).findByText('t2.small')).toBeInTheDocument();
    expect(within(dialog).queryByText('t3.zonal')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('t4g.small')).not.toBeInTheDocument();
    await user.click(await within(dialog).findByText('t3.small'));
    await user.click(within(dialog).getByRole('button', { name: 'Apply' }));

    // Assert
    expect(
      await screen.findByText(
        `Successfully changed the instance type of ${INSTANCE_ID} to t3.small`,
      ),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', instancesApiUrls.setting(INSTANCE_ID, 'instance-type')),
    ).toEqual([{ instanceType: 't3.small' }]);
  });

  it('should save edited user data', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: {
        body: { instance: createInstanceDetail({ state: 'stopped', statusChecks: null }) },
      },
      [`GET ${instancesApiUrls.setting(INSTANCE_ID, 'user-data')}`]: {
        body: { userData: '#!/bin/bash\necho one', isBinary: false },
      },
      [`PUT ${instancesApiUrls.setting(INSTANCE_ID, 'user-data')}`]: { status: 204 },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));
    await screen.findByRole('heading', { level: 1, name: /Instance summary/ });
    await chooseAction(user, 'Edit user data');
    const dialog = await screen.findByRole('dialog', { name: 'Edit user data' });
    const textarea = await within(dialog).findByRole('textbox', { name: /New user data/ });

    // Act
    await user.clear(textarea);
    await user.type(textarea, 'echo two');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated user data for ${INSTANCE_ID}`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', instancesApiUrls.setting(INSTANCE_ID, 'user-data')),
    ).toEqual([
      {
        userData: 'echo two',
        loaded: { userData: '#!/bin/bash\necho one', isBinary: false },
      },
    ]);
  });

  it('should remove the IAM role with No IAM role', async () => {
    // Arrange
    const user = userEvent.setup();
    const profileArn = 'arn:aws:iam::000000000000:instance-profile/web';
    const fetchMock = mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: {
        body: {
          instance: createInstanceDetail({
            iamInstanceProfileArn: profileArn,
            iamRoleName: 'web-role',
          }),
        },
      },
      [instancesApiUrls.instanceProfiles]: {
        body: {
          instanceProfiles: [
            {
              instanceProfileName: 'web',
              instanceProfileId: 'AIPA1',
              arn: profileArn,
              roleNames: ['web-role'],
            },
          ],
        },
      },
      [`PUT ${instancesApiUrls.setting(INSTANCE_ID, 'iam-instance-profile')}`]: { status: 204 },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));
    await screen.findByRole('heading', { level: 1, name: /Instance summary/ });
    await chooseAction(user, 'Modify IAM role');
    const dialog = await screen.findByRole('dialog', { name: 'Modify IAM role' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: /^IAM role/ }));
    await user.click(await within(dialog).findByText('No IAM role'));
    await user.click(within(dialog).getByRole('button', { name: 'Update IAM role' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the IAM role of ${INSTANCE_ID}`),
    ).toBeInTheDocument();
    expect(
      getRequestBodies(
        fetchMock,
        'PUT',
        instancesApiUrls.setting(INSTANCE_ID, 'iam-instance-profile'),
      ),
    ).toEqual([{ instanceProfileArn: null }]);
  });

  describe('Monitoring and Storage tabs', () => {
    const NOW = new Date('2026-12-08T10:00:00.000Z');
    const HOUR_MS = 3_600_000;

    function metricsUrl(hours: number, period: number): string {
      const startTime = NOW.getTime() - hours * HOUR_MS;
      return `${instancesApiUrls.detail(INSTANCE_ID)}/metrics?startTime=${startTime}&endTime=${NOW.getTime()}&period=${period}`;
    }

    beforeEach(() => {
      // Only Date is faked: the graphs ask for a window that ends now, and timers must keep running
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should graph the last hour of the instance metrics with the console titles', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
        [metricsUrl(1, 60)]: {
          body: {
            metrics: [
              {
                id: 'cpuUtilization',
                label: 'CPUUtilization',
                points: [{ timestamp: '2026-12-08T09:35:00.000Z', value: 0 }],
              },
              { id: 'networkIn', label: 'NetworkIn', points: [] },
            ],
          },
        },
      });
      renderApp(ec2Paths.instance(INSTANCE_ID));

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Monitoring' }));

      // Assert
      const cpu = await screen.findByRole('region', { name: 'CPU utilization (%)' });
      expect(within(cpu).getByText('CPUUtilization')).toBeInTheDocument();
      const network = screen.getByRole('region', { name: 'Network in (bytes)' });
      expect(within(network).getByText('No data available.')).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Metadata no token (count)' })).toBeInTheDocument();
      expect(
        screen.getByText(
          'Basic monitoring: Amazon EC2 sends the instance metrics to Amazon CloudWatch every 5 minutes.',
        ),
      ).toBeInTheDocument();
    });

    it('should read the metrics again for the time range the user picks', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
        [metricsUrl(1, 60)]: { body: { metrics: [] } },
        [metricsUrl(24, 300)]: { body: { metrics: [] } },
      });
      renderApp(ec2Paths.instance(INSTANCE_ID));
      await user.click(await screen.findByRole('tab', { name: 'Monitoring' }));
      await screen.findByRole('region', { name: 'CPU utilization (%)' });

      // Act
      await user.click(screen.getByRole('button', { name: '1d' }));

      // Assert
      await vi.waitFor(() =>
        expect(getRequestBodies(fetchMock, 'GET', metricsUrl(24, 300))).toHaveLength(1),
      );
    });

    it('should graph the volumes of the instance in the Storage tab', async () => {
      // Arrange
      const user = userEvent.setup();
      const volumeId = 'vol-00000000000000156';
      const detailUrl = instancesApiUrls.detail(INSTANCE_ID);
      const startTime = NOW.getTime() - HOUR_MS;
      mockApi({
        [detailUrl]: { body: { instance: createInstanceDetail() } },
        [`${detailUrl}/block-devices`]: {
          body: {
            blockDevices: [
              {
                deviceName: '/dev/xvda',
                volumeId,
                attachmentStatus: 'attached',
                attachTime: null,
                deleteOnTermination: true,
                sizeGiB: 8,
                volumeState: 'in-use',
                volumeType: 'gp3',
                encrypted: false,
                kmsKeyId: null,
              },
            ],
          },
        },
        [`${detailUrl}/volume-metrics?startTime=${startTime}&endTime=${NOW.getTime()}&period=60`]: {
          body: {
            volumeMetrics: [
              {
                volumeId,
                metrics: [
                  {
                    id: 'readThroughput',
                    label: 'VolumeReadBytes',
                    points: [{ timestamp: '2026-12-08T09:35:00.000Z', value: 2 }],
                  },
                  { id: 'writeThroughput', label: 'VolumeWriteBytes', points: [] },
                ],
              },
            ],
          },
        },
      });
      renderApp(ec2Paths.instance(INSTANCE_ID));

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Storage' }));

      // Assert
      const read = await screen.findByRole('region', { name: 'Read throughput (KiB/s)' });
      expect(await within(read).findByText(volumeId)).toBeInTheDocument();
      const write = screen.getByRole('region', { name: 'Write throughput (KiB/s)' });
      expect(within(write).getByText('No data available.')).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Write operations (Ops/s)' })).toBeInTheDocument();
    });

    it('should show an error with a retry when the metrics cannot be read', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
        [metricsUrl(1, 60)]: {
          status: 503,
          body: errorBody('EMULATOR_UNREACHABLE', 'The emulator is not reachable.'),
        },
      });
      renderApp(ec2Paths.instance(INSTANCE_ID));

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Monitoring' }));

      // Assert
      expect(await screen.findByText(/The emulator is not reachable/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    });
  });

  it('should open Create image from the Actions menu of a running instance', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
      [`${instancesApiUrls.detail(INSTANCE_ID)}/block-devices`]: { body: { blockDevices: [] } },
    });
    renderApp(ec2Paths.instance(INSTANCE_ID));
    await screen.findByRole('heading', { level: 1, name: /Instance summary/ });

    // Act
    await chooseAction(user, 'Create image');

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create image' }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue(`${INSTANCE_ID} (web)`)).toBeInTheDocument();
  });
});
