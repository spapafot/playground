import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { INSTANCE_NAME } from '../instances/instances-test-data';
import { catalogRoutes } from '../lightsail-test-data';
import { alarmDraftErrors, type AlarmDraft } from './alarm-form';
import {
  defaultAlarmName,
  formatAlarmNotifications,
  fromGraphValue,
  toGraphValue,
} from './monitoring-format';
import { ALARMS_API, CONTACT_METHODS_API, testAlarm, testContact } from './monitoring-test-data';

const PAGE = '/lightsail/notifications';

describe('AlarmNotificationsPage', () => {
  it('should show the captured texts when nothing is in alarm or pending', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [ALARMS_API]: { body: { alarms: [testAlarm()] } },
      [CONTACT_METHODS_API]: {
        body: { contactMethods: [testContact({ protocol: 'SMS', status: 'Valid' })] },
      },
    });

    // Act
    renderApp(PAGE);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Alarm notifications' }),
    ).toBeVisible();
    expect(
      screen.getByText(
        'Displays notifications for any alarms with the In alarm state that you have configured.',
      ),
    ).toBeVisible();
    expect(
      await screen.findByText("You don't have any alarms with the In alarm state."),
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Contacts pending verification' })).toBeVisible();
    expect(
      await screen.findByText("You don't have any email contacts that are pending verification."),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: /Create|Add/ })).not.toBeInTheDocument();
  });

  it('should list alarms in the In alarm state and email contacts pending verification', async () => {
    // Arrange
    mockApi({
      ...catalogRoutes,
      [ALARMS_API]: {
        body: {
          alarms: [testAlarm({ state: 'ALARM' }), testAlarm({ name: 'lc-ls-ok', state: 'OK' })],
        },
      },
      [CONTACT_METHODS_API]: { body: { contactMethods: [testContact()] } },
    });

    // Act
    renderApp(PAGE);

    // Assert
    const alarms = await screen.findByRole('table', { name: 'Alarms in the In alarm state' });
    expect(within(alarms).getByText(`${INSTANCE_NAME}-CPUUtilization-1`)).toBeVisible();
    expect(within(alarms).getByRole('link', { name: INSTANCE_NAME })).toHaveAttribute(
      'href',
      `/lightsail/instances/${INSTANCE_NAME}?tab=metrics`,
    );
    expect(within(alarms).getByText('CPU utilization')).toBeVisible();
    expect(within(alarms).queryByText('lc-ls-ok')).not.toBeInTheDocument();
    const contacts = await screen.findByRole('table', { name: 'Contacts pending verification' });
    expect(within(contacts).getByText('lc-ls@example.com')).toBeVisible();
  });
});

describe('alarm helpers', () => {
  const draft: AlarmDraft = {
    alarmName: 'lc-ls-web-1-CPUUtilization-1',
    comparisonOperator: 'GreaterThanThreshold',
    threshold: '80',
    datapointsToAlarm: '1',
    evaluationPeriods: '2',
    treatMissingData: 'missing',
    notificationEnabled: true,
    contactProtocols: [],
    notificationTriggers: ['ALARM'],
  };

  it('should accept a valid draft and report each field to fix', () => {
    expect(alarmDraftErrors(draft, [])).toEqual({});
    expect(
      alarmDraftErrors(
        {
          ...draft,
          alarmName: 'bad name',
          threshold: 'x',
          datapointsToAlarm: '3',
          contactProtocols: ['Email'],
          notificationTriggers: [],
        },
        [],
      ),
    ).toEqual({
      alarmName: expect.stringContaining('2 to 255 characters'),
      threshold: 'Enter a number.',
      periods: expect.stringContaining('at most that many datapoints'),
      triggers: 'Choose at least one state to be notified of.',
    });
    expect(alarmDraftErrors(draft, [draft.alarmName]).alarmName).toMatch(/already exists/);
  });

  it('should graph burst capacity in minutes and name alarms after the instance', () => {
    expect(toGraphValue('BurstCapacityTime', 600)).toBe(10);
    expect(fromGraphValue('BurstCapacityTime', 10)).toBe(600);
    expect(toGraphValue('CPUUtilization', 80)).toBe(80);
    expect(defaultAlarmName('web', 'NetworkIn', ['web-NetworkIn-1'])).toBe('web-NetworkIn-2');
    expect(formatAlarmNotifications(testAlarm({ notificationEnabled: false }))).toBe('Off');
    expect(formatAlarmNotifications(testAlarm({ contactProtocols: [] }))).toBe('-');
  });
});
