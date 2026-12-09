import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { APP_ID, appPath, appRoutes } from '../hosting/hosting-test-fixtures';
import { dismissAmplifyToast, resetNavbarState } from '../ui';
import type { AmplifyAlarm } from './monitoring-types';

const ALARMS_PATH = appPath('/alarms');
const TOPICS_PATH = appPath('/alarm-topics');

function makeAlarm(overrides: Partial<AmplifyAlarm> = {}): AmplifyAlarm {
  const alarmName = overrides.alarmName ?? 'lc-amp-requests';
  return {
    alarmName,
    alarmArn: `arn:aws:cloudwatch:us-east-1:000000000000:alarm:${alarmName}`,
    state: 'INSUFFICIENT_DATA',
    stateUpdatedTimestamp: '2026-12-09T10:00:00.000Z',
    metricName: 'Requests',
    statistic: 'Sum',
    comparisonOperator: 'GreaterThanOrEqualToThreshold',
    threshold: 1,
    evaluationPeriods: 1,
    period: 60,
    alarmActions: [],
    ...overrides,
  };
}

describe('AlarmsPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should list the alarms with their state and condition', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [ALARMS_PATH]: { body: { alarms: [makeAlarm()] } } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/alarms`);

    // Assert
    const table = await screen.findByRole('table', { name: 'Alarms' });
    const row = await within(table).findByRole('row', { name: /lc-amp-requests/ });
    expect(within(row).getByText('Insufficient data')).toBeInTheDocument();
    expect(
      within(row).getByText('Requests >= 1 for 1 datapoints within 1 minute'),
    ).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'View in CloudWatch' })).toHaveAttribute(
      'href',
      '/cloudwatch/alarms/lc-amp-requests',
    );
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  it('should show the error state when alarms fail to load', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [ALARMS_PATH]: { status: 500, body: {} } });

    // Act
    renderApp(`/amplify/apps/${APP_ID}/alarms`);

    // Assert
    expect(await screen.findByText('Failed to load alarms')).toBeInTheDocument();
  });

  it('should delete the selected alarms after confirming', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [ALARMS_PATH]: { body: { alarms: [makeAlarm(), makeAlarm({ alarmName: 'lc-amp-5xx' })] } },
      [`DELETE ${ALARMS_PATH}`]: { status: 204 },
    });
    const user = userEvent.setup();
    renderApp(`/amplify/apps/${APP_ID}/alarms`);
    const table = await screen.findByRole('table', { name: 'Alarms' });

    // Act
    const row = await within(table).findByRole('row', { name: /lc-amp-5xx/ });
    await user.click(within(row).getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete alarms?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted 1 alarm(s).')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', ALARMS_PATH)).toEqual([
      { alarmNames: ['lc-amp-5xx'] },
    ]);
  });
});

describe('CreateAlarmDialog', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  async function openDialog(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
    renderApp(`/amplify/apps/${APP_ID}/alarms`);
    await user.click(await screen.findByRole('button', { name: 'Create alarm' }));
    return screen.findByRole('dialog', { name: 'Create alarm' });
  }

  it('should require a name and a valid email', async () => {
    // Arrange
    const fetchMock = mockApi({ ...appRoutes(), [ALARMS_PATH]: { body: { alarms: [] } } });
    const user = userEvent.setup();
    const dialog = await openDialog(user);

    // Act
    await user.type(within(dialog).getByLabelText('Alarm notification email 1'), 'nope');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    // Assert
    expect(within(dialog).getByText('Required')).toBeInTheDocument();
    expect(within(dialog).getByText('Enter a valid email address.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ALARMS_PATH)).toEqual([]);
  });

  it('should limit the evaluation to 7 days', async () => {
    // Arrange
    mockApi({ ...appRoutes(), [ALARMS_PATH]: { body: { alarms: [] } } });
    const user = userEvent.setup();
    const dialog = await openDialog(user);

    // Act
    await user.selectOptions(within(dialog).getByLabelText('Period'), '3600');
    const periods = within(dialog).getByLabelText('Evaluation periods');
    await user.clear(periods);
    await user.type(periods, '169');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    // Assert
    expect(within(dialog).getByText('The periods can cover at most 7 days.')).toBeInTheDocument();
  });

  it('should create an alarm with a new topic and show the toast', async () => {
    // Arrange
    const fetchMock = mockApi({
      ...appRoutes(),
      [ALARMS_PATH]: { body: { alarms: [] } },
      [`POST ${ALARMS_PATH}`]: {
        status: 201,
        body: { alarm: makeAlarm({ alarmName: 'lc-amp-latency', metricName: 'Latency' }) },
      },
    });
    const user = userEvent.setup();
    const dialog = await openDialog(user);

    // Act
    await user.selectOptions(within(dialog).getByLabelText('Metric'), 'Latency');
    await user.type(within(dialog).getByLabelText('Name of alarm'), 'lc-amp-latency');
    await user.type(within(dialog).getByLabelText('Alarm notification email 1'), 'a@example.com');
    await user.click(within(dialog).getByRole('button', { name: 'Add new' }));
    await user.type(within(dialog).getByLabelText('Alarm notification email 2'), 'b@example.com');
    const threshold = within(dialog).getByLabelText('Threshold');
    await user.clear(threshold);
    await user.type(threshold, '250');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    // Assert
    expect(await screen.findByText('Successfully created lc-amp-latency.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ALARMS_PATH)).toEqual([
      {
        alarmName: 'lc-amp-latency',
        metricName: 'Latency',
        comparisonOperator: 'GreaterThanOrEqualToThreshold',
        threshold: 250,
        evaluationPeriods: 1,
        period: 60,
        notification: { type: 'NEW', emails: ['a@example.com', 'b@example.com'] },
      },
    ]);
  });

  it('should send an existing topic when one is chosen', async () => {
    // Arrange
    const topicArn = 'arn:aws:sns:us-east-1:000000000000:lc-amp-topic';
    const fetchMock = mockApi({
      ...appRoutes(),
      [ALARMS_PATH]: { body: { alarms: [] } },
      [TOPICS_PATH]: { body: { topics: [{ topicArn, name: 'lc-amp-topic' }] } },
      [`POST ${ALARMS_PATH}`]: { status: 201, body: { alarm: makeAlarm() } },
    });
    const user = userEvent.setup();
    const dialog = await openDialog(user);

    // Act
    await user.type(within(dialog).getByLabelText('Name of alarm'), 'lc-amp-requests');
    await user.click(within(dialog).getByRole('radio', { name: /Existing/ }));
    await within(dialog).findByRole('option', { name: 'lc-amp-topic' });
    await user.selectOptions(within(dialog).getByLabelText('SNS topic'), 'lc-amp-topic');
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    // Assert
    await screen.findByText('Successfully created lc-amp-requests.');
    expect(getRequestBodies(fetchMock, 'POST', ALARMS_PATH)).toEqual([
      expect.objectContaining({ notification: { type: 'EXISTING', topicArn } }),
    ]);
  });
});
