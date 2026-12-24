import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, lateRoute, mockApi, renderApp } from '../../../test/test-utils';
import { createScalingPolicyPath, editScalingPolicyPath } from './auto-scaling-groups-routes';
import {
  ALARMS_PATH,
  GROUP_NAME,
  TARGET_GROUPS_PATH,
  VERSIONS_PATH,
  group,
  groupApiPath,
  policy,
  scalingAlarm,
  targetGroup,
  templateVersion,
} from './asg-test-data';

const POLICIES_PATH = `${groupApiPath()}/policies`;

const STEP_POLICY = policy({
  policyName: 'steps',
  policyType: 'StepScaling',
  targetTracking: null,
  adjustmentType: 'ChangeInCapacity',
  metricAggregationType: 'Average',
  steps: [{ lowerBound: 0, upperBound: null, adjustment: 1 }],
  alarmNames: ['cpu-high'],
});

function mockPolicyApi(
  targetGroupArns: string[] = [],
  policies = [policy({ policyName: 'cpu50' }), STEP_POLICY],
  extraRoutes: Parameters<typeof mockApi>[0] = {},
) {
  return mockApi({
    [groupApiPath()]: { body: { autoScalingGroup: group({ targetGroupArns }) } },
    [POLICIES_PATH]: { body: { policies } },
    [`PATCH ${POLICIES_PATH}/steps`]: { body: { policy: STEP_POLICY } },
    [ALARMS_PATH]: {
      body: { alarms: [scalingAlarm(), scalingAlarm({ alarmName: 'cpu-90', threshold: 90 })] },
    },
    [`${groupApiPath()}/scheduled-actions`]: { body: { scheduledActions: [] } },
    [`POST ${POLICIES_PATH}`]: {
      status: 201,
      body: { policy: policy({ policyName: 'Target Tracking Policy' }) },
    },
    [TARGET_GROUPS_PATH]: { body: { targetGroups: [targetGroup()] } },
    [VERSIONS_PATH]: { body: { versions: [templateVersion()] } },
    [`${groupApiPath()}/activities`]: { body: { activities: [] } },
    ...extraRoutes,
  });
}

describe('create', () => {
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

  it('should create a simple scaling policy for an alarm', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPolicyApi();
    renderApp(createScalingPolicyPath(GROUP_NAME));
    await user.click(await screen.findByRole('button', { name: /^Policy type/ }));
    await user.click(await screen.findByRole('option', { name: 'Simple scaling' }));
    await user.type(screen.getByRole('textbox', { name: 'Scaling policy name' }), 'shrink');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(screen.getByText('Choose a CloudWatch alarm.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^CloudWatch alarm/ }));
    await user.click(await screen.findByRole('option', { name: /cpu-high/ }));
    await user.click(screen.getByRole('button', { name: /Action/ }));
    await user.click(await screen.findByRole('option', { name: 'Remove' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Amount/ }), {
      target: { value: '2' },
    });
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Successfully created scaling policy shrink.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', POLICIES_PATH)).toEqual([
      {
        policyType: 'SimpleScaling',
        policyName: 'shrink',
        alarmName: 'cpu-high',
        adjustmentType: 'ChangeInCapacity',
        scalingAdjustment: -2,
        cooldown: 300,
      },
    ]);
  });
});

describe('edit', () => {
  it('should add a step to a step scaling policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPolicyApi();
    renderApp(editScalingPolicyPath(GROUP_NAME, 'steps'));
    expect(await screen.findByRole('textbox', { name: 'Scaling policy name' })).toBeDisabled();

    // Act
    await user.click(screen.getByRole('button', { name: 'Add step' }));
    fireEvent.change(screen.getByRole('textbox', { name: /Step 1: upper bound/ }), {
      target: { value: '85' },
    });
    fireEvent.change(screen.getByRole('spinbutton', { name: /Step 2: amount/ }), {
      target: { value: '3' },
    });
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Successfully updated scaling policy steps.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', `${POLICIES_PATH}/steps`)).toEqual([
      {
        policyType: 'StepScaling',
        adjustmentType: 'ChangeInCapacity',
        minAdjustmentMagnitude: null,
        steps: [
          { lowerBound: 0, upperBound: 15, adjustment: 1 },
          { lowerBound: 15, adjustment: 3 },
        ],
      },
    ]);
  });

  it('should change nothing when the user changes nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const unset = { ...STEP_POLICY, estimatedInstanceWarmup: null };
    const fetchMock = mockPolicyApi([], [unset]);
    renderApp(editScalingPolicyPath(GROUP_NAME, 'steps'));
    expect(await screen.findByRole('spinbutton', { name: /Instance warmup/ })).toHaveValue(null);

    // Act
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Successfully updated scaling policy steps.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', `${POLICIES_PATH}/steps`)).toEqual([
      { policyType: 'StepScaling' },
    ]);
  });

  it('should save the other settings of a policy that has no alarm', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPolicyApi([], [{ ...STEP_POLICY, alarmNames: [] }]);
    renderApp(editScalingPolicyPath(GROUP_NAME, 'steps'));
    fireEvent.change(await screen.findByRole('spinbutton', { name: /Instance warmup/ }), {
      target: { value: '60' },
    });
    expect(screen.getByText(/Without one, their bounds and amounts stay/)).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Successfully updated scaling policy steps.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', `${POLICIES_PATH}/steps`)).toEqual([
      { policyType: 'StepScaling', instanceWarmup: 60 },
    ]);
  });

  it('should report a saved edit of a policy that cannot be edited any more', async () => {
    // Arrange
    const user = userEvent.setup();
    let isSaved = false;
    const changedElsewhere = {
      ...STEP_POLICY,
      steps: [
        { lowerBound: null, upperBound: 0, adjustment: -1 },
        { lowerBound: 0, upperBound: null, adjustment: 2 },
      ],
    };
    mockPolicyApi([], [STEP_POLICY], {
      [POLICIES_PATH]: () => ({ body: { policies: [isSaved ? changedElsewhere : STEP_POLICY] } }),
      // Answers last, so the page changes before the refresh after the save is over
      [groupApiPath()]: lateRoute({ body: { autoScalingGroup: group({ targetGroupArns: [] }) } }),
      [`PATCH ${POLICIES_PATH}/steps`]: () => {
        isSaved = true;
        return { body: { policy: changedElsewhere } };
      },
    });
    renderApp(editScalingPolicyPath(GROUP_NAME, 'steps'));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText("This policy can't be edited here")).toBeVisible();
    expect(screen.getByText('Successfully updated scaling policy steps.')).toBeVisible();
  });

  it('should name the other alarms of a policy and replace only the one in the form', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockPolicyApi(
      [],
      [{ ...STEP_POLICY, alarmNames: ['cpu-high', 'queue-long'] }],
    );
    renderApp(editScalingPolicyPath(GROUP_NAME, 'steps'));
    expect(
      await screen.findByText(/Other alarms also run this policy: queue-long\./),
    ).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: /^CloudWatch alarm/ }));
    await user.click(await screen.findByRole('option', { name: /cpu-90/ }));
    await user.click(screen.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Successfully updated scaling policy steps.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', `${POLICIES_PATH}/steps`)).toEqual([
      { policyType: 'StepScaling', alarmName: 'cpu-90', replacedAlarmName: 'cpu-high' },
    ]);
  });

  it('should not offer to edit a policy whose steps scale both ways', async () => {
    // Arrange
    const bothWays = {
      ...STEP_POLICY,
      policyName: 'both-ways',
      steps: [
        { lowerBound: null, upperBound: 0, adjustment: -1 },
        { lowerBound: 0, upperBound: null, adjustment: 2 },
      ],
    };
    mockPolicyApi([], [bothWays]);

    // Act
    renderApp(editScalingPolicyPath(GROUP_NAME, 'both-ways'));

    // Assert
    expect(await screen.findByText("This policy can't be edited here")).toBeVisible();
    expect(screen.getByRole('link', { name: `Go to ${GROUP_NAME}` })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument();
  });

  it('should not offer to edit a policy with a customized metric', async () => {
    // Arrange
    const tracking = policy().targetTracking!;
    mockPolicyApi(
      [],
      [
        policy({
          policyName: 'queue',
          targetTracking: { ...tracking, metricType: null, customizedMetric: true },
        }),
      ],
    );

    // Act
    renderApp(editScalingPolicyPath(GROUP_NAME, 'queue'));

    // Assert
    expect(await screen.findByText("This policy can't be edited here")).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Update' })).not.toBeInTheDocument();
  });

  it('should show the not found state for a missing policy', async () => {
    // Arrange
    mockPolicyApi();

    // Act
    renderApp(editScalingPolicyPath(GROUP_NAME, 'missing'));

    // Assert
    expect(await screen.findByText('Dynamic scaling policy not found')).toBeInTheDocument();
  });
});
