import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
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
  TEMPLATE_NAME,
  TOPIC_ARN,
  TOPICS_PATH,
  VERSIONS_PATH,
  VPC_ID,
  group,
  launchTemplate,
  subnet,
  targetGroup,
  templateVersion,
  vpc,
} from './asg-test-data';

type User = ReturnType<typeof userEvent.setup>;

function mockWizardApi(existingGroups = [group({ name: 'existing-group' })]) {
  return mockApi({
    [GROUPS_PATH]: { body: { autoScalingGroups: existingGroups } },
    [`POST ${GROUPS_PATH}`]: { status: 201, body: { autoScalingGroup: group() } },
    [LAUNCH_TEMPLATES_PATH]: { body: { launchTemplates: [launchTemplate()] } },
    [VERSIONS_PATH]: {
      body: {
        versions: [
          templateVersion({ versionNumber: 2, defaultVersion: false, instanceType: 't3.small' }),
          templateVersion(),
        ],
      },
    },
    [TOPICS_PATH]: { body: { topics: [{ topicArn: TOPIC_ARN, name: 'ops' }] } },
    '/api/ec2/network/vpcs': { body: { vpcs: [vpc] } },
    [`/api/ec2/network/subnets?vpcId=${VPC_ID}`]: {
      body: { subnets: [subnet(SUBNET_A, 'us-east-1a'), subnet(SUBNET_B, 'us-east-1b')] },
    },
    [TARGET_GROUPS_PATH]: {
      body: {
        targetGroups: [
          targetGroup(),
          targetGroup({ targetGroupArn: 'arn:ip', targetGroupName: 'ip-tg', targetType: 'ip' }),
        ],
      },
    },
  });
}

async function next(user: User): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Next' }));
}

async function chooseTemplate(user: User): Promise<void> {
  await user.type(
    await screen.findByRole('textbox', { name: 'Auto Scaling group name' }),
    GROUP_NAME,
  );
  await user.click(screen.getByRole('button', { name: /^Launch template/ }));
  await user.click(await screen.findByRole('option', { name: new RegExp(TEMPLATE_NAME) }));
}

describe('CreateAutoScalingGroupPage', () => {
  it('should ask for a name and a launch template before step 2', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi();
    renderApp(ec2Paths.createAutoScalingGroup);
    await screen.findByRole('textbox', { name: 'Auto Scaling group name' });

    // Act
    await next(user);

    // Assert
    expect(screen.getByText('Enter a name for the Auto Scaling group.')).toBeInTheDocument();
    expect(screen.getByText('Choose a launch template.')).toBeInTheDocument();
  });

  it('should refuse the name of an existing group', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi();
    renderApp(ec2Paths.createAutoScalingGroup);
    const name = await screen.findByRole('textbox', { name: 'Auto Scaling group name' });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Launch template/ })).toBeEnabled(),
    );

    // Act
    await user.type(name, 'existing-group');
    await next(user);

    // Assert
    expect(
      await screen.findByText('An Auto Scaling group with this name already exists.'),
    ).toBeInTheDocument();
  });

  it('should show the chosen version of the launch template', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi();
    renderApp(ec2Paths.createAutoScalingGroup);
    await chooseTemplate(user);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Version/ }));
    await user.click(await screen.findByRole('option', { name: 'Latest (2)' }));

    // Assert
    expect(await screen.findByText('t3.small')).toBeInTheDocument();
    expect(screen.getByText('web-key')).toBeInTheDocument();
  });

  it('should choose the template and the version of the link', async () => {
    // Arrange
    mockWizardApi();

    // Act
    renderApp(`${ec2Paths.createAutoScalingGroup}?launchTemplateId=${TEMPLATE_ID}&version=2`);

    // Assert
    expect(
      await screen.findByRole('button', { name: new RegExp(`^Launch template.*${TEMPLATE_NAME}`) }),
    ).toBeInTheDocument();
    expect(await screen.findByText('t3.small')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Version 2/ })).toBeInTheDocument();
  });

  it('should choose the default version when the link names only the template', async () => {
    // Arrange
    mockWizardApi();

    // Act
    renderApp(`${ec2Paths.createAutoScalingGroup}?launchTemplateId=${TEMPLATE_ID}`);

    // Assert
    expect(await screen.findByRole('button', { name: /^Version Default \(1\)/ })).toBeVisible();
  });

  it('should ask for a template when the one of the link is gone', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi();
    renderApp(`${ec2Paths.createAutoScalingGroup}?launchTemplateId=lt-gone&version=2`);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /^Version/ })).not.toBeInTheDocument(),
    );

    // Act
    await next(user);

    // Assert
    expect(await screen.findByText('Choose a launch template.')).toBeInTheDocument();
  });

  it('should ask for a version when the one of the link is gone', async () => {
    // Arrange
    const user = userEvent.setup();
    mockWizardApi();
    renderApp(`${ec2Paths.createAutoScalingGroup}?launchTemplateId=${TEMPLATE_ID}&version=9`);
    expect(await screen.findByText('Select a version')).toBeVisible();
    await user.type(screen.getByRole('textbox', { name: /Auto Scaling group name/ }), 'web');

    // Act
    await next(user);

    // Assert
    expect(await screen.findByText('Choose a version.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Choose launch template/ })).toBeVisible();
  });

  it('should create the group with target groups, a policy, a notification and tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi();
    renderApp(ec2Paths.createAutoScalingGroup);
    await chooseTemplate(user);
    await next(user);

    // Step 2: the default VPC is preselected
    await user.click(await screen.findByRole('button', { name: /Availability Zones and subnets/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_A) }));
    await user.click(screen.getByRole('option', { name: new RegExp(SUBNET_B) }));
    await next(user);

    // Step 3
    await user.click(
      await screen.findByRole('radio', { name: /Attach to an existing load balancer/ }),
    );
    await user.click(screen.getByRole('button', { name: /Existing load balancer target groups/ }));
    expect(screen.queryByRole('option', { name: /ip-tg/ })).toBeNull();
    await user.click(await screen.findByRole('option', { name: /web-tg/ }));
    await user.click(screen.getByRole('checkbox', { name: /Turn on Elastic Load Balancing/ }));
    await next(user);

    // Step 4
    const desired = await screen.findByRole('spinbutton', { name: 'Desired capacity' });
    await user.clear(desired);
    await user.type(desired, '2');
    const max = screen.getByRole('spinbutton', { name: 'Max desired capacity' });
    await user.clear(max);
    await user.type(max, '2');
    await user.click(screen.getByRole('radio', { name: /Target tracking scaling policy/ }));
    await user.click(screen.getByRole('button', { name: /^Metric type/ }));
    await user.click(
      await screen.findByRole('option', {
        name: 'Application Load Balancer request count per target',
      }),
    );
    await user.click(screen.getByRole('button', { name: /^Target group/ }));
    await user.click(await screen.findByRole('option', { name: 'web-tg' }));
    const target = screen.getByRole('spinbutton', { name: 'Target value' });
    await user.clear(target);
    await user.type(target, '100');
    await next(user);

    // Step 5
    await user.click(await screen.findByRole('button', { name: 'Add notification' }));
    await next(user);
    expect(await screen.findByText('Choose an SNS topic.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^SNS topic/ }));
    await user.click(await screen.findByRole('option', { name: /ops/ }));
    await user.click(screen.getByRole('checkbox', { name: /Fail to launch/ }));
    await user.click(screen.getByRole('checkbox', { name: /Fail to terminate/ }));
    await next(user);

    // Step 6
    await user.click(await screen.findByRole('button', { name: 'Add tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter value'), 'web');
    await user.click(screen.getByRole('checkbox', { name: /Tag new instances/ }));
    await next(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create Auto Scaling group' }));

    // Assert
    expect(
      await screen.findByText(`Successfully created Auto Scaling group ${GROUP_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', GROUPS_PATH)).toEqual([
      {
        name: GROUP_NAME,
        launchTemplateId: TEMPLATE_ID,
        launchTemplateVersion: '$Default',
        subnetIds: [SUBNET_A, SUBNET_B],
        targetGroupArns: [TARGET_GROUP_ARN],
        healthCheckType: 'ELB',
        healthCheckGracePeriod: 300,
        desiredCapacity: 2,
        minSize: 1,
        maxSize: 2,
        notifications: [
          {
            topicArn: TOPIC_ARN,
            types: ['autoscaling:EC2_INSTANCE_LAUNCH', 'autoscaling:EC2_INSTANCE_TERMINATE'],
          },
        ],
        tags: [{ key: 'team', value: 'web', propagateAtLaunch: false }],
        scalingPolicy: {
          policyType: 'TargetTrackingScaling',
          policyName: 'Target Tracking Policy',
          metricType: 'ALBRequestCountPerTarget',
          targetValue: 100,
          instanceWarmup: 300,
          disableScaleIn: false,
          targetGroupArn: TARGET_GROUP_ARN,
        },
      },
    ]);
  });

  it('should send no target groups and no policy with the defaults', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi([]);
    renderApp(ec2Paths.createAutoScalingGroup);
    await chooseTemplate(user);
    await next(user);
    await user.click(await screen.findByRole('button', { name: /Availability Zones and subnets/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_A) }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Skip to review' }));
    await user.click(await screen.findByRole('button', { name: 'Create Auto Scaling group' }));

    // Assert
    await screen.findByText(`Successfully created Auto Scaling group ${GROUP_NAME}.`);
    expect(getRequestBodies(fetchMock, 'POST', GROUPS_PATH)).toEqual([
      expect.objectContaining({
        subnetIds: [SUBNET_A],
        targetGroupArns: [],
        healthCheckType: 'EC2',
        desiredCapacity: 1,
        minSize: 1,
        maxSize: 1,
        tags: [],
      }),
    ]);
    const [body] = getRequestBodies(fetchMock, 'POST', GROUPS_PATH);
    expect(body).not.toHaveProperty('scalingPolicy');
    expect(body).not.toHaveProperty('instanceMaintenancePolicy');
  });

  it('should create the group with an instance maintenance policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockWizardApi([]);
    renderApp(ec2Paths.createAutoScalingGroup);
    await chooseTemplate(user);
    await next(user);
    await user.click(await screen.findByRole('button', { name: /Availability Zones and subnets/ }));
    await user.click(await screen.findByRole('option', { name: new RegExp(SUBNET_A) }));
    await next(user);
    await next(user);

    // Act
    await user.click(await screen.findByRole('radio', { name: /^Terminate and launch/ }));
    const min = screen.getByRole('spinbutton', { name: 'Set healthy percentage Min' });
    fireEvent.change(min, { target: { value: '101' } });
    await next(user);
    expect(await screen.findByText('Enter a whole number from 0 to 100.')).toBeInTheDocument();
    fireEvent.change(min, { target: { value: '50' } });
    await user.click(screen.getByRole('button', { name: 'Skip to review' }));
    expect(await screen.findByText('Terminate and launch')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create Auto Scaling group' }));

    // Assert
    await screen.findByText(`Successfully created Auto Scaling group ${GROUP_NAME}.`);
    expect(getRequestBodies(fetchMock, 'POST', GROUPS_PATH)).toMatchObject([
      { instanceMaintenancePolicy: { minHealthyPercentage: 50, maxHealthyPercentage: 100 } },
    ]);
  });
});
