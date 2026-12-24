import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  GROUP_NAME,
  GROUPS_PATH,
  LAUNCH_TEMPLATES_PATH,
  SUBNET_A,
  SUBNET_B,
  TARGET_GROUP_ARN,
  TARGET_GROUPS_PATH,
  TEMPLATE_ID,
  TOPIC_ARN,
  TOPICS_PATH,
  VERSIONS_PATH,
  group,
  groupApiPath,
  launchTemplate,
  subnet,
  targetGroup,
  templateVersion,
} from './asg-test-data';

const SETTINGS_PATH = `${groupApiPath()}/settings`;
const PROCESSES_PATH = `${groupApiPath()}/suspended-processes`;
const TAGS_PATH = `${groupApiPath()}/tags`;
const NOTIFICATIONS_PATH = `${groupApiPath()}/notifications`;
const GROUP_METRICS_PATH = `${groupApiPath()}/group-metrics`;
const OTHER_TARGET_GROUP_ARN = `${TARGET_GROUP_ARN}-other`;
const MAINTENANCE_POLICY = { minHealthyPercentage: 90, maxHealthyPercentage: 120 };
const UPDATED = `Successfully updated Auto Scaling group ${GROUP_NAME}.`;

function mockGroup(
  overrides: Parameters<typeof group>[0] = {},
  extraRoutes: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    [groupApiPath()]: { body: { autoScalingGroup: group(overrides) } },
    [GROUPS_PATH]: { body: { autoScalingGroups: [] } },
    [LAUNCH_TEMPLATES_PATH]: { body: { launchTemplates: [launchTemplate()] } },
    [VERSIONS_PATH]: {
      body: {
        versions: [templateVersion({ versionNumber: 2, defaultVersion: false }), templateVersion()],
      },
    },
    [TARGET_GROUPS_PATH]: {
      body: {
        targetGroups: [
          targetGroup(),
          targetGroup({ targetGroupArn: OTHER_TARGET_GROUP_ARN, targetGroupName: 'other-tg' }),
        ],
      },
    },
    '/api/ec2/network/subnets': {
      body: { subnets: [subnet(SUBNET_A, 'us-east-1a'), subnet(SUBNET_B, 'us-east-1b')] },
    },
    [`/api/ec2/network/subnets?vpcId=${subnet(SUBNET_A, 'us-east-1a').vpcId}`]: {
      body: { subnets: [subnet(SUBNET_A, 'us-east-1a'), subnet(SUBNET_B, 'us-east-1b')] },
    },
    [`${groupApiPath()}/activities`]: { body: { activities: [] } },
    [TOPICS_PATH]: { body: { topics: [{ topicArn: TOPIC_ARN, name: 'ops' }] } },
    [NOTIFICATIONS_PATH]: {
      body: {
        notifications: [{ topicArn: TOPIC_ARN, types: ['autoscaling:EC2_INSTANCE_LAUNCH'] }],
      },
    },
    [`PUT ${SETTINGS_PATH}`]: { status: 204 },
    [`PATCH ${PROCESSES_PATH}`]: { status: 204 },
    [`PUT ${TAGS_PATH}`]: { status: 204 },
    [`POST ${NOTIFICATIONS_PATH}`]: { status: 201, body: {} },
    [`PATCH ${NOTIFICATIONS_PATH}`]: { status: 204 },
    [`PUT ${GROUP_METRICS_PATH}`]: { status: 204 },
    [`DELETE ${NOTIFICATIONS_PATH}?topicArn=${encodeURIComponent(TOPIC_ARN)}`]: { status: 204 },
    '/api/ec2/network/vpcs': {
      body: {
        vpcs: [
          {
            vpcId: subnet(SUBNET_A, 'us-east-1a').vpcId,
            name: null,
            cidrBlock: '172.31.0.0/16',
            isDefault: true,
            state: 'available',
          },
        ],
      },
    },
    ...extraRoutes,
  });
}

async function openDialog(user: ReturnType<typeof userEvent.setup>, buttonName: string) {
  await user.click(await screen.findByRole('button', { name: buttonName }));
  return within(screen.getByRole('dialog'));
}

describe('Auto Scaling group settings', () => {
  it('should save another launch template version', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit launch template');

    // Act
    await user.click(await dialog.findByRole('button', { name: /^Version/ }));
    await user.click(await screen.findByRole('option', { name: /^2/ }));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(UPDATED)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([
      { launchTemplate: { launchTemplateId: TEMPLATE_ID, version: '2' } },
    ]);
  });

  it('should not send a launch template that the user did not change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit launch template');
    await dialog.findByRole('button', { name: /^Version/ });

    // Act
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([]);
  });

  it('should show a mixed instances policy and say that it stays', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup({
      mixedInstancesPolicy: {
        instanceTypes: ['t3.small', 't3.micro'],
        onDemandBaseCapacity: 1,
        onDemandPercentageAboveBaseCapacity: 50,
        spotAllocationStrategy: 'price-capacity-optimized',
      },
    });

    // Act
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));

    // Assert
    expect(
      await screen.findByRole('heading', { name: 'Mixed instances policy' }),
    ).toBeInTheDocument();
    expect(screen.getByText('t3.small, t3.micro')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();

    // Act
    const dialog = await openDialog(user, 'Edit launch template');

    // Assert
    expect(dialog.getByText(/Only the launch template in the policy changes/)).toBeInTheDocument();
  });

  it('should attach another target group of the same VPC', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit load balancing');

    // Act
    await user.click(dialog.getByRole('button', { name: /Existing load balancer target groups/ }));
    await user.click(await screen.findByRole('option', { name: /other-tg/ }));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(UPDATED)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([
      { addedTargetGroupArns: [OTHER_TARGET_GROUP_ARN], removedTargetGroupArns: [] },
    ]);
  });

  it('should not save a group without a subnet', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ subnetIds: [SUBNET_A] });
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit network');

    // Act
    await user.click(
      await dialog.findByRole('button', { name: new RegExp(`Remove .*${SUBNET_A}`) }),
    );
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(
      dialog.getByText('Choose at least one Availability Zone and subnet.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toHaveLength(0);
  });

  it('should ask for a subnet only after the first try to save', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup({ subnetIds: [SUBNET_A] });
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit network');

    // Act
    await user.click(
      await dialog.findByRole('button', { name: new RegExp(`Remove .*${SUBNET_A}`) }),
    );

    // Assert
    expect(
      dialog.queryByText('Choose at least one Availability Zone and subnet.'),
    ).not.toBeInTheDocument();
  });

  it('should keep the zone of a group without subnets when another one is added', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ subnetIds: [], availabilityZones: ['us-east-1b'] });
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit network');
    expect(dialog.getByText(/default subnets of the default VPC/)).toBeInTheDocument();
    await dialog.findByRole('button', { name: new RegExp(`Remove .*${SUBNET_B}`) });

    // Act
    await user.click(dialog.getByRole('button', { name: /^Availability Zones and subnets/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_A) }));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(UPDATED)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([
      { addedSubnetIds: [SUBNET_B, SUBNET_A] },
    ]);
  });

  it('should keep a target group that the list does not offer', async () => {
    // Arrange
    const user = userEvent.setup();
    const goneArn = `${TARGET_GROUP_ARN}-gone`;
    const fetchMock = mockGroup({ targetGroupArns: [goneArn] });
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit load balancing');
    expect(await dialog.findByText(goneArn)).toBeInTheDocument();

    // Act
    await user.click(dialog.getByRole('button', { name: /Existing load balancer target groups/ }));
    await user.click(await screen.findByRole('option', { name: /other-tg/ }));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(UPDATED)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([
      { addedTargetGroupArns: [OTHER_TARGET_GROUP_ARN], removedTargetGroupArns: [] },
    ]);
  });

  it('should show inside the dialog why a save failed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup(
      {},
      {
        [`PUT ${SETTINGS_PATH}`]: {
          status: 400,
          body: errorBody('ValidationError', 'The grace period is too long.'),
        },
      },
    );
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit health checks');
    fireEvent.change(dialog.getByRole('spinbutton'), { target: { value: '301' } });

    // Act
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    const alert = await dialog.findByRole('alert');
    expect(alert).toHaveTextContent('The grace period is too long.');
    expect(alert).toHaveTextContent(`Failed to update Auto Scaling group ${GROUP_NAME}`);
    expect(screen.getAllByText('The grace period is too long.')).toHaveLength(1);
    expect(dialog.getByRole('spinbutton')).toHaveValue(301);
  });

  it('should show one message after two equal changes', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));

    // Act
    for (const seconds of ['301', '302']) {
      const dialog = await openDialog(user, 'Edit health checks');
      fireEvent.change(dialog.getByRole('spinbutton'), { target: { value: seconds } });
      await user.click(dialog.getByRole('button', { name: 'Update' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }

    // Assert
    expect(await screen.findAllByText(UPDATED)).toHaveLength(1);
  });

  it('should give a group its first instance maintenance policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    expect(await screen.findByText('No instance maintenance policy')).toBeInTheDocument();
    const dialog = await openDialog(user, 'Edit instance maintenance policy');
    expect(dialog.queryByRole('spinbutton')).not.toBeInTheDocument();

    // Act
    await user.click(dialog.getByRole('radio', { name: /^Launch before terminating/ }));
    expect(dialog.getByRole('spinbutton', { name: 'Set healthy percentage Min' })).toBeDisabled();
    expect(dialog.getByRole('spinbutton', { name: 'Set healthy percentage Min' })).toHaveValue(100);
    fireEvent.change(dialog.getByRole('spinbutton', { name: 'Set healthy percentage Max' }), {
      target: { value: '150' },
    });
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(UPDATED)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([
      {
        instanceMaintenancePolicy: {
          policy: { minHealthyPercentage: 100, maxHealthyPercentage: 150 },
          loaded: null,
        },
      },
    ]);
  });

  it('should show the instance maintenance policy and remove it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ instanceMaintenancePolicy: MAINTENANCE_POLICY });
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    expect(await screen.findByText('Custom policy')).toBeInTheDocument();
    expect(screen.getByText('120%')).toBeInTheDocument();
    const dialog = await openDialog(user, 'Edit instance maintenance policy');

    // Act
    await user.click(dialog.getByRole('radio', { name: /^No instance maintenance policy/ }));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(UPDATED)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([
      { instanceMaintenancePolicy: { policy: null, loaded: MAINTENANCE_POLICY } },
    ]);
  });

  it('should not send a maintenance policy that is the same after all', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ instanceMaintenancePolicy: MAINTENANCE_POLICY });
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit instance maintenance policy');

    // Act
    await user.click(dialog.getByRole('radio', { name: /^Terminate and launch/ }));
    expect(dialog.getByRole('spinbutton', { name: 'Set healthy percentage Max' })).toHaveValue(100);
    await user.click(dialog.getByRole('radio', { name: /^Custom policy/ }));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([]);
  });

  it('should keep the dialog open when the maintenance policy changed elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The policy changed since you opened this page.';
    mockGroup(
      { instanceMaintenancePolicy: MAINTENANCE_POLICY },
      { [`PUT ${SETTINGS_PATH}`]: { status: 409, body: errorBody('ChangedSinceOpened', message) } },
    );
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit instance maintenance policy');

    // Act
    fireEvent.change(dialog.getByRole('spinbutton', { name: 'Set healthy percentage Min' }), {
      target: { value: '80' },
    });
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    await expectErrorInDialog('Edit instance maintenance policy', {
      header: `Failed to update Auto Scaling group ${GROUP_NAME}`,
      message,
    });
  });

  it('should not send percentages that are too far apart', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ instanceMaintenancePolicy: MAINTENANCE_POLICY });
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit instance maintenance policy');

    // Act
    fireEvent.change(dialog.getByRole('spinbutton', { name: 'Set healthy percentage Max' }), {
      target: { value: '195' },
    });
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(dialog.getByText('Enter at most 100 more than the minimum.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([]);
  });

  it('should suspend a process and turn the lifetime and warmup settings off', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ maxInstanceLifetime: 604_800, defaultInstanceWarmup: 60 });
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit advanced configurations');

    // Act
    await user.click(dialog.getByRole('button', { name: /Choose processes to suspend/ }));
    await user.click(await screen.findByRole('option', { name: /AZ rebalance/ }));
    fireEvent.change(dialog.getByRole('spinbutton', { name: /Maximum instance lifetime/ }), {
      target: { value: '' },
    });
    await user.click(dialog.getByRole('checkbox', { name: /default instance warmup/ }));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(UPDATED)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([
      { maxInstanceLifetime: null, defaultInstanceWarmup: null },
    ]);
    expect(getRequestBodies(fetchMock, 'PATCH', PROCESSES_PATH)).toEqual([
      { suspended: ['AZRebalance'], resumed: [] },
    ]);
  });

  it('should send only the changed setting, and keep a lifetime that is no whole day', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      maxInstanceLifetime: 129_600,
      suspendedProcesses: ['Launch'],
      deletionProtection: 'prevent-all-deletion',
    });
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit advanced configurations');
    expect(dialog.getByRole('spinbutton', { name: /Maximum instance lifetime/ })).toHaveValue(1.5);

    // Act
    fireEvent.change(dialog.getByRole('spinbutton', { name: /Default cooldown/ }), {
      target: { value: '60' },
    });
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(UPDATED)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([{ defaultCooldown: 60 }]);
    expect(getRequestBodies(fetchMock, 'PATCH', PROCESSES_PATH)).toEqual([
      { suspended: [], resumed: [] },
    ]);
  });

  it('should send only the grace period when the health check type stays', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit health checks');

    // Act
    fireEvent.change(dialog.getByRole('spinbutton'), { target: { value: '45' } });
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(UPDATED)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([
      { healthCheckGracePeriod: 45 },
    ]);
  });

  it('should send the added and the removed subnet', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({ subnetIds: [SUBNET_A] });
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit network');

    // Act
    await user.click(
      await dialog.findByRole('button', { name: new RegExp(`Remove .*${SUBNET_A}`) }),
    );
    await user.click(dialog.getByRole('button', { name: /Availability Zones and subnets/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_B) }));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(UPDATED)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toEqual([
      { addedSubnetIds: [SUBNET_B], removedSubnetIds: [SUBNET_A] },
    ]);
  });

  it('should refuse a lifetime above one year', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    const dialog = await openDialog(user, 'Edit advanced configurations');

    // Act
    fireEvent.change(dialog.getByRole('spinbutton', { name: /Maximum instance lifetime/ }), {
      target: { value: '366' },
    });
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(dialog.getByText(/Enter a whole number of days from 1 to 365/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', SETTINGS_PATH)).toHaveLength(0);
  });

  it('should save the edited tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    await user.click(await screen.findByRole('tab', { name: 'Tags' }));
    const dialog = await openDialog(user, 'Edit');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Add tag' }));
    fireEvent.change(dialog.getAllByPlaceholderText('Enter key')[1] as HTMLElement, {
      target: { value: 'team' },
    });
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(/Successfully updated the tags/)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS_PATH)).toEqual([
      {
        tags: [
          { key: 'Name', value: 'web', propagateAtLaunch: true },
          { key: 'team', value: '', propagateAtLaunch: true },
        ],
      },
    ]);
  });
});

describe('Auto Scaling activity notifications', () => {
  it('should refuse a second notification for the same topic', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    await user.click(await screen.findByRole('tab', { name: 'Activity' }));
    await screen.findByRole('link', { name: 'ops' });
    const dialog = await openDialog(user, 'Create notification');

    // Act
    await user.click(dialog.getByRole('button', { name: /^SNS topic/ }));
    await user.click(await screen.findByRole('option', { name: /ops/ }));
    await user.click(dialog.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      dialog.getByText('The group already has a notification for this topic.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', NOTIFICATIONS_PATH)).toHaveLength(0);
  });

  it('should change the events of a notification', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    await user.click(await screen.findByRole('tab', { name: 'Activity' }));
    await user.click(await screen.findByRole('radio', { name: 'Select ops' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('checkbox', { name: /Terminate/ }));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Successfully updated the notification for ops.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', NOTIFICATIONS_PATH)).toEqual([
      {
        topicArn: TOPIC_ARN,
        addedTypes: ['autoscaling:EC2_INSTANCE_TERMINATE'],
        removedTypes: [],
      },
    ]);
  });

  it('should name a test notification and keep it when another event is added', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup(
      {},
      {
        [NOTIFICATIONS_PATH]: {
          body: {
            notifications: [
              {
                topicArn: TOPIC_ARN,
                types: ['autoscaling:EC2_INSTANCE_LAUNCH', 'autoscaling:TEST_NOTIFICATION'],
              },
            ],
          },
        },
      },
    );
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    await user.click(await screen.findByRole('tab', { name: 'Activity' }));
    expect(await screen.findByText('Launch, Test notification')).toBeVisible();
    await user.click(screen.getByRole('radio', { name: 'Select ops' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    expect(dialog.getByText('Stays on as well: Test notification.')).toBeInTheDocument();
    await user.click(dialog.getByRole('checkbox', { name: /Fail to launch/ }));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Successfully updated the notification for ops.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', NOTIFICATIONS_PATH)).toEqual([
      {
        topicArn: TOPIC_ARN,
        addedTypes: ['autoscaling:EC2_INSTANCE_LAUNCH_ERROR'],
        removedTypes: [],
      },
    ]);
  });

  it('should delete a notification', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    await user.click(await screen.findByRole('tab', { name: 'Activity' }));
    await user.click(await screen.findByRole('radio', { name: 'Select ops' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Notification ops was deleted.')).toBeVisible();
  });
});

describe('Auto Scaling group metrics', () => {
  it('should switch the group metrics on', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    await user.click(await screen.findByRole('tab', { name: 'Monitoring' }));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Enable' }));

    // Assert
    expect(await screen.findByText('Successfully enabled group metrics collection.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', GROUP_METRICS_PATH)).toEqual([{ enabled: true }]);
  });
});
