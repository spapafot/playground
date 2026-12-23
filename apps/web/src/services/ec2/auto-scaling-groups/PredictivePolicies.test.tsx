import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { createPredictivePolicyPath, editPredictivePolicyPath } from './auto-scaling-groups-routes';
import type { PolicyForecast, PredictiveScalingSummary } from './auto-scaling-groups-types';
import {
  ALARMS_PATH,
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
const POLICY_PATH = `${POLICIES_PATH}/ahead`;
const NO_FORECAST: PolicyForecast = {
  startTime: '2030-01-01T08:00:00.000Z',
  endTime: '2030-01-03T08:00:00.000Z',
  load: [],
  capacity: [],
};

function predictivePolicy(overrides: Partial<PredictiveScalingSummary> = {}) {
  return policy({
    policyName: 'ahead',
    policyType: 'PredictiveScaling',
    targetTracking: null,
    alarmNames: [],
    predictive: {
      metricType: 'ASGCPUUtilization',
      resourceLabel: null,
      targetValue: 40,
      scalesFromForecast: false,
      schedulingBufferSeconds: 300,
      maxCapacityBuffer: null,
      ...overrides,
    },
  });
}

function mockGroup({
  policies = [predictivePolicy()],
  forecast = NO_FORECAST,
  targetGroupArns = [] as string[],
} = {}) {
  let current = policies;
  return mockApi({
    [groupApiPath()]: { body: { autoScalingGroup: group({ targetGroupArns }) } },
    [VERSIONS_PATH]: { body: { versions: [templateVersion()] } },
    [ALARMS_PATH]: { body: { alarms: [] } },
    [TARGET_GROUPS_PATH]: { body: { targetGroups: [targetGroup()] } },
    [`${groupApiPath()}/scheduled-actions`]: { body: { scheduledActions: [] } },
    [`${groupApiPath()}/activities`]: { body: { activities: [] } },
    [POLICIES_PATH]: () => ({ body: { policies: current } }),
    [`POST ${POLICIES_PATH}`]: { status: 201, body: { policy: predictivePolicy() } },
    [`PATCH ${POLICY_PATH}`]: { body: { policy: predictivePolicy() } },
    [`DELETE ${POLICY_PATH}`]: () => {
      current = [];
      return { status: 204 };
    },
    [`${POLICY_PATH}/forecast`]: { body: { forecast } },
  });
}

async function openTab(user: UserEvent): Promise<void> {
  renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
  await user.click(await screen.findByRole('tab', { name: 'Automatic scaling' }));
}

describe('predictive scaling policies of a group', () => {
  it('should list them apart from the dynamic policies', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup({
      policies: [
        policy({ policyName: 'cpu50' }),
        predictivePolicy({ scalesFromForecast: true, maxCapacityBuffer: 10 }),
      ],
    });

    // Act
    await openTab(user);

    // Assert
    expect(
      await screen.findByRole('heading', { name: /^Dynamic scaling policies\s*\(1\)/ }),
    ).toBeVisible();
    expect(
      screen.getByRole('heading', { name: /^Predictive scaling policies\s*\(1\)/ }),
    ).toBeVisible();
    expect(screen.getByText('CPU utilization')).toBeVisible();
    expect(screen.getByText('Up to 10 percent above the forecast capacity')).toBeVisible();
    expect(
      screen.getByText(
        'The emulator makes the forecasts, but it never scales the group from them.',
      ),
    ).toBeVisible();
  });

  it('should say why a new policy has no forecast', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup();
    await openTab(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Forecast for the next 48 hours' }));

    // Assert
    expect(await screen.findByText('No forecast yet')).toBeVisible();
  });

  it('should graph the load and the capacity of the forecast', async () => {
    // Arrange
    const user = userEvent.setup();
    const timestamp = '2030-01-01T09:00:00.000Z';
    mockGroup({
      forecast: {
        ...NO_FORECAST,
        load: [{ timestamp, value: 80 }],
        capacity: [{ timestamp, value: 2 }],
      },
    });
    await openTab(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Forecast for the next 48 hours' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Load forecast' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Capacity forecast' })).toBeVisible();
    expect(screen.queryByText('No forecast yet')).not.toBeInTheDocument();
  });

  it('should delete a policy', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup();
    await openTab(user);
    await user.click(await screen.findByRole('button', { name: /Actions for ahead/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Delete scaling policy' }));
    await user.type(dialog.getByRole('textbox'), 'delete');

    // Act
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Scaling policy ahead was deleted.')).toBeVisible();
    expect(await screen.findByText('No predictive scaling policies')).toBeVisible();
  });

  it('should not offer to edit a policy with custom metrics', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup({ policies: [predictivePolicy({ metricType: null })] });
    await openTab(user);

    // Act
    await user.click(await screen.findByRole('button', { name: /Actions for ahead/ }));

    // Assert
    expect(screen.getByText('Custom metrics')).toBeVisible();
    expect(screen.getByRole('menuitem', { name: /^Edit/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });
});

describe('create predictive scaling policy', () => {
  it('should create a policy that only forecasts by default', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(createPredictivePolicyPath(GROUP_NAME));
    await user.type(await screen.findByRole('textbox', { name: 'Policy name' }), 'week');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Successfully created scaling policy week.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_PATH)).toEqual([
      {
        policyType: 'PredictiveScaling',
        policyName: 'week',
        metricType: 'ASGCPUUtilization',
        targetValue: 40,
        scalesFromForecast: false,
        schedulingBufferSeconds: 300,
      },
    ]);
  });

  it('should send the target group of the request count', async () => {
    // Arrange
    const user = userEvent.setup();
    const { targetGroupArn } = targetGroup();
    const fetchMock = mockGroup({ targetGroupArns: [targetGroupArn] });
    renderApp(createPredictivePolicyPath(GROUP_NAME));
    await user.type(await screen.findByRole('textbox', { name: 'Policy name' }), 'requests');
    await user.click(screen.getByRole('button', { name: /^Metrics/ }));
    await user.click(
      await screen.findByRole('option', { name: 'Application Load Balancer request count' }),
    );
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(screen.getByText('Choose a target group.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /^Target group/ }));
    await user.click(await screen.findByRole('option', { name: /./ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', POLICIES_PATH)).toMatchObject([
        { metricType: 'ALBRequestCount', targetGroupArn },
      ]),
    );
  });

  it('should show what is wrong and send nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    renderApp(createPredictivePolicyPath(GROUP_NAME));
    await user.type(await screen.findByRole('textbox', { name: 'Policy name' }), 'ahead');
    await user.clear(screen.getByRole('spinbutton', { name: 'Target utilization' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Pre-launch instances' }), '00');
    await user.click(screen.getByRole('checkbox', { name: /Increase the maximum capacity/ }));
    await user.type(
      screen.getByRole('spinbutton', { name: 'Buffer above the forecast capacity' }),
      '1',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(screen.getByText('A scaling policy with this name already exists.')).toBeVisible();
    expect(screen.getByText('Enter a number greater than 0.')).toBeVisible();
    expect(screen.getByText('Enter a whole number from 0 to 3600.')).toBeVisible();
    expect(screen.getByText('Enter a whole number from 0 to 100.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_PATH)).toEqual([]);
  });
});

describe('edit predictive scaling policy', () => {
  it('should save only the changed setting and leave an unset time unset', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup({
      policies: [predictivePolicy({ maxCapacityBuffer: 0, schedulingBufferSeconds: null })],
    });
    renderApp(editPredictivePolicyPath(GROUP_NAME, 'ahead'));
    expect(await screen.findByRole('textbox', { name: 'Policy name' })).toBeDisabled();
    expect(screen.getByRole('spinbutton', { name: /Pre-launch instances/ })).toHaveValue(null);
    await user.click(screen.getByRole('checkbox', { name: 'Scale based on forecast' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Successfully updated scaling policy ahead.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', POLICY_PATH)).toEqual([
      { policyType: 'PredictiveScaling', scalesFromForecast: true },
    ]);
  });

  it('should not offer a form for a policy with custom metrics', async () => {
    // Arrange
    mockGroup({ policies: [predictivePolicy({ metricType: null })] });

    // Act
    renderApp(editPredictivePolicyPath(GROUP_NAME, 'ahead'));

    // Assert
    expect(await screen.findByText("This policy can't be edited here")).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument();
  });

  it('should show the not-found state for a dynamic policy', async () => {
    // Arrange
    mockGroup({ policies: [policy({ policyName: 'cpu50' })] });

    // Act
    renderApp(editPredictivePolicyPath(GROUP_NAME, 'cpu50'));

    // Assert
    expect(await screen.findByText('Predictive scaling policy not found')).toBeVisible();
  });
});
