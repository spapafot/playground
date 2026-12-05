import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  GROUP_NAME,
  GROUPS_PATH,
  INSTANCE_ID,
  OTHER_INSTANCE_ID,
  TEMPLATE_NAME,
  VERSIONS_PATH,
  group,
  groupApiPath,
  groupInstance,
  policy,
  templateVersion,
} from './asg-test-data';

const ACTIVITIES_PATH = `${groupApiPath()}/activities`;
const POLICIES_PATH = `${groupApiPath()}/policies`;

function mockGroup(overrides: Parameters<typeof group>[0] = {}) {
  return mockApi({
    [groupApiPath()]: { body: { autoScalingGroup: group(overrides) } },
    [VERSIONS_PATH]: {
      body: {
        versions: [templateVersion({ versionNumber: 2, defaultVersion: false }), templateVersion()],
      },
    },
    [ACTIVITIES_PATH]: {
      body: {
        activities: [
          {
            activityId: 'a-1',
            statusCode: 'Successful',
            statusMessage: null,
            description: `Launching a new EC2 instance: ${INSTANCE_ID}`,
            cause: 'an Auto Scaling group was created: changing the desired capacity from 0 to 1.',
            progress: 100,
            startTime: '2026-11-15T09:26:23.389Z',
            endTime: '2026-11-15T09:26:23.889Z',
          },
        ],
      },
    },
    [POLICIES_PATH]: { body: { policies: [policy()] } },
    [`DELETE ${groupApiPath()}`]: { status: 204 },
    [GROUPS_PATH]: { body: { autoScalingGroups: [] } },
  });
}

describe('AutoScalingGroupDetailPage', () => {
  it('should show the group details and the default launch template version', async () => {
    // Arrange
    mockGroup();

    // Act
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));

    // Assert
    expect(await screen.findByRole('heading', { name: GROUP_NAME, level: 1 })).toBeVisible();
    expect(await screen.findByText('first version')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: TEMPLATE_NAME })).toHaveAttribute(
      'href',
      ec2Paths.launchTemplate('lt-0000000000000012d'),
    );
    expect(screen.getByRole('link', { name: 'web-tg' })).toHaveAttribute(
      'href',
      ec2Paths.targetGroup('web-tg'),
    );
    expect(screen.getByText('EC2, ELB')).toBeInTheDocument();
    expect(screen.getAllByText('300 seconds')).toHaveLength(2);
  });

  it('should list the activities', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Activity' }));

    // Assert
    expect(
      await screen.findByText(`Launching a new EC2 instance: ${INSTANCE_ID}`),
    ).toBeInTheDocument();
    expect(screen.getByText('Successful')).toBeInTheDocument();
  });

  it('should describe the target tracking policy as the console does', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Automatic scaling' }));

    // Assert
    expect(
      await screen.findByText('As required to maintain Average CPU utilization at 50'),
    ).toBeInTheDocument();
    expect(screen.getByText('Add or remove capacity units as required')).toBeInTheDocument();
    expect(
      screen.getByText('300 seconds to warm up before including in metric'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create dynamic scaling policy' })).toBeEnabled();
  });

  it('should warn about instances terminated outside the group', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup({
      desiredCapacity: 2,
      instances: [
        groupInstance(),
        groupInstance({ instanceId: OTHER_INSTANCE_ID, ec2State: 'terminated' }),
      ],
    });
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Instance management' }));

    // Assert
    expect(
      screen.getByText(/Some instances were terminated outside this Auto Scaling group/),
    ).toBeInTheDocument();
    const row = screen.getByRole('link', { name: OTHER_INSTANCE_ID }).closest('tr') as HTMLElement;
    expect(within(row).getByText('InService')).toBeInTheDocument();
    expect(within(row).getByText('Terminated')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: INSTANCE_ID })).toHaveAttribute(
      'href',
      ec2Paths.instance(INSTANCE_ID),
    );
  });

  it('should show the tags with Tag new instances', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));

    // Act
    await user.click(await screen.findByRole('tab', { name: 'Tags' }));

    // Assert
    const row = screen.getByText('Name').closest('tr') as HTMLElement;
    expect(within(row).getByText('web')).toBeInTheDocument();
    expect(within(row).getByText('Yes')).toBeInTheDocument();
  });

  it('should delete the group and return to the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Successfully deleted Auto Scaling group ${GROUP_NAME}.`),
    ).toBeVisible();
    expect(await screen.findByText('No Auto Scaling groups')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', groupApiPath())).toHaveLength(1);
  });

  it('should show the not found state for a missing group', async () => {
    // Arrange
    mockApi({
      [groupApiPath('missing')]: {
        status: 404,
        body: errorBody(
          'AutoScalingGroupNotFound',
          'The Auto Scaling group missing does not exist.',
        ),
      },
    });

    // Act
    renderApp(ec2Paths.autoScalingGroup('missing'));

    // Assert
    expect(await screen.findByText('Auto Scaling group not found')).toBeInTheDocument();
  });
});
