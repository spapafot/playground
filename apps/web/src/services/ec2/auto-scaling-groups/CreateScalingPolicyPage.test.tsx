import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createScalingPolicyPath } from './auto-scaling-groups-routes';
import {
  GROUP_NAME,
  TARGET_GROUPS_PATH,
  VERSIONS_PATH,
  group,
  groupApiPath,
  policy,
  targetGroup,
  templateVersion,
} from './asg-test-data';

const POLICIES_PATH = `${groupApiPath()}/policies`;

function mockPolicyApi(targetGroupArns: string[] = []) {
  return mockApi({
    [groupApiPath()]: { body: { autoScalingGroup: group({ targetGroupArns }) } },
    [POLICIES_PATH]: { body: { policies: [policy({ policyName: 'cpu50' })] } },
    [`POST ${POLICIES_PATH}`]: {
      status: 201,
      body: { policy: policy({ policyName: 'Target Tracking Policy' }) },
    },
    [TARGET_GROUPS_PATH]: { body: { targetGroups: [targetGroup()] } },
    [VERSIONS_PATH]: { body: { versions: [templateVersion()] } },
    [`${groupApiPath()}/activities`]: { body: { activities: [] } },
  });
}

describe('CreateScalingPolicyPage', () => {
  it('should create a target tracking policy and return to the group', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPolicyApi();
    renderApp(createScalingPolicyPath(GROUP_NAME));
    await user.click(await screen.findByRole('button', { name: /^Metric type/ }));
    await user.click(await screen.findByRole('option', { name: 'Average network out (bytes)' }));
    const target = screen.getByRole('spinbutton', { name: 'Target value' });
    await user.clear(target);
    await user.type(target, '1000000');
    await user.click(
      screen.getByRole('checkbox', { name: 'Disable scale in to create only a scale-out policy' }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText('Successfully created scaling policy Target Tracking Policy.'),
    ).toBeVisible();
    expect(await screen.findByRole('heading', { name: GROUP_NAME, level: 1 })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_PATH)).toEqual([
      {
        policyType: 'TargetTrackingScaling',
        policyName: 'Target Tracking Policy',
        metricType: 'ASGAverageNetworkOut',
        targetValue: 1000000,
        instanceWarmup: 300,
        disableScaleIn: true,
      },
    ]);
  });

  it('should refuse the name of an existing policy, which the emulator would replace', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPolicyApi();
    renderApp(createScalingPolicyPath(GROUP_NAME));
    const name = await screen.findByRole('textbox', { name: 'Scaling policy name' });
    await user.clear(name);
    await user.type(name, 'cpu50');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText('A scaling policy with this name already exists.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_PATH)).toHaveLength(0);
  });

  it('should offer the request count metric only with an ALB target group', async () => {
    // Arrange
    const user = userEvent.setup();
    mockPolicyApi();
    renderApp(createScalingPolicyPath(GROUP_NAME));

    // Act
    await user.click(await screen.findByRole('button', { name: /^Metric type/ }));

    // Assert
    expect(
      await screen.findByRole('option', {
        name: /Application Load Balancer request count per target/,
      }),
    ).toHaveAttribute('aria-disabled', 'true');
  });
});
