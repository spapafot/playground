import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  ALARMS_PATH,
  GROUP_NAME,
  GROUPS_PATH,
  VERSIONS_PATH,
  group,
  groupApiPath,
  policy,
  scalingAlarm,
  scheduledAction,
  templateVersion,
} from './asg-test-data';

const POLICIES_PATH = `${groupApiPath()}/policies`;
const SCHEDULED_ACTIONS_PATH = `${groupApiPath()}/scheduled-actions`;

const STEP_POLICY = policy({
  policyName: 'steps',
  policyType: 'StepScaling',
  targetTracking: null,
  adjustmentType: 'ChangeInCapacity',
  steps: [{ lowerBound: 0, upperBound: null, adjustment: 1 }],
  alarmNames: ['cpu-high'],
});

function mockGroup(policies = [STEP_POLICY]) {
  return mockApi({
    [groupApiPath()]: { body: { autoScalingGroup: group() } },
    [GROUPS_PATH]: { body: { autoScalingGroups: [] } },
    [VERSIONS_PATH]: { body: { versions: [templateVersion()] } },
    [POLICIES_PATH]: { body: { policies } },
    [ALARMS_PATH]: { body: { alarms: [scalingAlarm()] } },
    [SCHEDULED_ACTIONS_PATH]: { body: { scheduledActions: [scheduledAction()] } },
    [`POST ${SCHEDULED_ACTIONS_PATH}`]: {
      status: 201,
      body: { scheduledAction: { name: 'nightly' } },
    },
    [`PUT ${SCHEDULED_ACTIONS_PATH}/office-hours`]: { status: 204 },
    [`DELETE ${SCHEDULED_ACTIONS_PATH}/office-hours`]: { status: 204 },
    [`PUT ${POLICIES_PATH}/steps/enabled`]: { status: 204 },
    [`POST ${POLICIES_PATH}/steps/execute`]: { status: 204 },
    [`DELETE ${POLICIES_PATH}/steps`]: { status: 204 },
  });
}

async function openTab(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  renderApp(ec2Paths.autoScalingGroup(GROUP_NAME));
  await user.click(await screen.findByRole('tab', { name: 'Automatic scaling' }));
}

async function choosePolicyAction(
  user: ReturnType<typeof userEvent.setup>,
  action: string,
): Promise<void> {
  await user.click(await screen.findByRole('button', { name: 'Actions for steps' }));
  await user.click(await screen.findByRole('menuitem', { name: action }));
}

describe('dynamic scaling policies', () => {
  it('should link the alarm and describe the steps of a step scaling policy', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup();

    // Act
    await openTab(user);

    // Assert
    expect(await screen.findByRole('link', { name: 'cpu-high' })).toHaveAttribute(
      'href',
      '/cloudwatch/alarms/cpu-high',
    );
    expect(
      await screen.findByText('breaches the alarm threshold: CPUUtilization > 70'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Add 1 capacity units when 70 <= CPUUtilization < +infinity'),
    ).toBeInTheDocument();
  });

  it('should disable a policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    await openTab(user);

    // Act
    await choosePolicyAction(user, 'Disable');

    // Assert
    expect(await screen.findByText('Successfully disabled scaling policy steps.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${POLICIES_PATH}/steps/enabled`)).toEqual([
      { enabled: false },
    ]);
  });

  it('should ask for a metric value before it executes a step scaling policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    await openTab(user);
    await screen.findByText(/breaches the alarm threshold/);
    await choosePolicyAction(user, 'Execute');
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Execute' }));
    expect(dialog.getByText('Enter a number.')).toBeInTheDocument();
    await user.type(dialog.getByRole('textbox', { name: 'Metric value' }), '75.5');
    await user.click(dialog.getByRole('button', { name: 'Execute' }));

    // Assert
    expect(await screen.findByText('Successfully executed scaling policy steps.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${POLICIES_PATH}/steps/execute`)).toEqual([
      { metricValue: 75.5, breachThreshold: 70 },
    ]);
  });

  it('should not offer to execute a target tracking policy', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup([policy({ policyName: 'steps' })]);
    await openTab(user);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Actions for steps' }));

    // Assert
    expect(await screen.findByRole('menuitem', { name: /Execute/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should delete a policy', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup();
    await openTab(user);
    await choosePolicyAction(user, 'Delete');
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Scaling policy steps was deleted.')).toBeVisible();
  });
});

describe('scheduled actions', () => {
  it('should create an action that runs every day', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    await openTab(user);
    await user.click(await screen.findByRole('button', { name: 'Create scheduled action' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.type(dialog.getByRole('textbox', { name: 'Name' }), 'nightly');
    await user.type(dialog.getByRole('spinbutton', { name: /Desired capacity/ }), '0');
    await user.click(dialog.getByRole('button', { name: /^Recurrence/ }));
    await user.click(await screen.findByRole('option', { name: 'Every day' }));
    await user.click(dialog.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Successfully created scheduled action nightly.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', SCHEDULED_ACTIONS_PATH)).toEqual([
      expect.objectContaining({ name: 'nightly', desiredCapacity: 0, recurrence: '0 0 * * *' }),
    ]);
  });

  it('should keep the settings of an action that an edit does not change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroup();
    await openTab(user);
    await user.click(await screen.findByRole('radio', { name: 'Select office-hours' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    const max = dialog.getByRole('spinbutton', { name: /Max/ });
    await user.clear(max);
    await user.type(max, '5');
    // The start of the test data can be in the past when the test runs
    await user.clear(dialog.getByLabelText(/^Start time - optional: date/));
    await user.clear(dialog.getByLabelText(/^Start time - optional: time/));
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated scheduled action office-hours.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${SCHEDULED_ACTIONS_PATH}/office-hours`)).toEqual([
      {
        name: 'office-hours',
        minSize: 1,
        maxSize: 5,
        recurrence: '0 9 * * 1-5',
        timeZone: 'Europe/Athens',
      },
    ]);
  });

  it('should delete a scheduled action', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroup();
    await openTab(user);
    await user.click(await screen.findByRole('radio', { name: 'Select office-hours' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = within(screen.getByRole('dialog'));

    // Act
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Scheduled action office-hours was deleted.')).toBeVisible();
  });
});
