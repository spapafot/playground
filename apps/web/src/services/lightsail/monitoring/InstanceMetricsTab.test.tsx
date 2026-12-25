import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { INSTANCE_NAME, instanceApi, testInstanceDetail } from '../instances/instances-test-data';
import { catalogRoutes } from '../lightsail-test-data';
import {
  ALARMS_API,
  CONTACT_METHODS_API,
  metricsAnswer,
  metricsApi,
  testAlarm,
  testContact,
} from './monitoring-test-data';

const PAGE = `/lightsail/instances/${INSTANCE_NAME}?tab=metrics`;
const ALARM_NAME = `${INSTANCE_NAME}-CPUUtilization-1`;

function tabRoutes(extra: Parameters<typeof mockApi>[0] = {}) {
  return {
    ...catalogRoutes,
    [instanceApi()]: { body: { instance: testInstanceDetail() } },
    [metricsApi('CPUUtilization')]: metricsAnswer('CPUUtilization', 'CPU utilization'),
    [metricsApi('MetadataNoToken')]: metricsAnswer(
      'MetadataNoToken',
      'Instance metadata service no token',
    ),
    [ALARMS_API]: { body: { alarms: [] } },
    [CONTACT_METHODS_API]: { body: { contactMethods: [] } },
    ...extra,
  };
}

describe('InstanceMetricsTab', () => {
  it('should graph CPU utilization with the zero-value note and no alarms', async () => {
    // Arrange
    mockApi(tabRoutes());

    // Act
    renderApp(PAGE);

    // Assert
    expect(await screen.findByRole('tab', { name: 'Metrics' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(await screen.findByRole('heading', { name: 'Metrics' })).toBeVisible();
    expect(
      screen.getByText(/The emulator answers one data point with the value 0 for each read/),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: '1d' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText('No alarms')).toBeVisible();
    expect(await screen.findByText('No contacts')).toBeVisible();
  });

  it('should add an alarm on the selected metric with an email contact', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      tabRoutes({
        [CONTACT_METHODS_API]: { body: { contactMethods: [testContact()] } },
        [`POST ${ALARMS_API}`]: { status: 201, body: { alarm: testAlarm() } },
      }),
    );
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Add alarm' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Threshold (percent)' }), '80');
    await user.clear(within(dialog).getByRole('spinbutton', { name: 'Evaluation periods' }));
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Evaluation periods' }), '2');
    await user.click(within(dialog).getByRole('checkbox', { name: /Email/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Create alarm' }));

    // Assert
    expect(await screen.findByText(`Created the alarm ${ALARM_NAME}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ALARMS_API)).toEqual([
      {
        alarmName: ALARM_NAME,
        metricName: 'CPUUtilization',
        monitoredResourceName: INSTANCE_NAME,
        comparisonOperator: 'GreaterThanOrEqualToThreshold',
        threshold: 80,
        evaluationPeriods: 2,
        datapointsToAlarm: 1,
        treatMissingData: 'missing',
        contactProtocols: ['Email'],
        notificationTriggers: ['ALARM'],
        notificationEnabled: true,
      },
    ]);
  });

  it('should refuse an alarm without a threshold', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(tabRoutes());
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Add alarm' }));
    const dialog = await screen.findByRole('dialog');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Create alarm' }));

    // Assert
    expect(within(dialog).getByText('Enter a number.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', ALARMS_API)).toHaveLength(0);
  });

  it('should keep the dialog with what was typed when the name is taken', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = `There is already an alarm named ${ALARM_NAME}. Enter another name.`;
    mockApi(
      tabRoutes({
        [`POST ${ALARMS_API}`]: {
          status: 409,
          body: errorBody('OperationFailureException', message),
        },
      }),
    );
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Add alarm' }));
    const dialog = await screen.findByRole('dialog');
    const threshold = within(dialog).getByRole('spinbutton', { name: 'Threshold (percent)' });
    await user.type(threshold, '80');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Create alarm' }));

    // Assert
    await expectErrorInDialog('Add alarm', { header: 'Failed to create the alarm', message });
    expect(threshold).toHaveValue(80);
  });

  it('should add an email contact from the alarm dialog and return to it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      tabRoutes({
        [`POST ${CONTACT_METHODS_API}`]: { status: 201, body: { contactMethod: testContact() } },
      }),
    );
    renderApp(PAGE);
    await user.click(await screen.findByRole('button', { name: 'Add alarm' }));
    const alarmDialog = await screen.findByRole('dialog');

    // Act
    await user.click(within(alarmDialog).getByRole('button', { name: 'Add email contact' }));
    const contactDialog = await screen.findByRole('dialog', { name: 'Add email contact' });
    await user.type(
      within(contactDialog).getByRole('textbox', { name: 'Email address' }),
      'lc-ls@example.com',
    );
    await user.click(within(contactDialog).getByRole('button', { name: 'Add contact' }));

    // Assert
    expect(
      await screen.findByText('Added the email contact lc-ls@example.com.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CONTACT_METHODS_API)).toEqual([
      { protocol: 'Email', contactEndpoint: 'lc-ls@example.com' },
    ]);
    expect(await screen.findByRole('dialog', { name: 'Add alarm' })).toBeVisible();
  });

  it('should test an alarm to In alarm and delete it', async () => {
    // Arrange
    const user = userEvent.setup();
    const testApi = `${ALARMS_API}/${ALARM_NAME}/test`;
    const deleteApi = `${ALARMS_API}/${ALARM_NAME}`;
    const fetchMock = mockApi(
      tabRoutes({
        [ALARMS_API]: { body: { alarms: [testAlarm()] } },
        [`POST ${testApi}`]: { status: 204 },
        [`DELETE ${deleteApi}`]: { status: 204 },
      }),
    );
    renderApp(PAGE);
    const table = await screen.findByRole('table', { name: 'Alarms' });
    expect(
      await within(table).findByText(
        'CPU utilization >= 80 percent for 1 out of 2 datapoints (5 minutes each)',
      ),
    ).toBeVisible();
    expect(within(table).getByText('Insufficient data')).toBeVisible();
    expect(within(table).getByText('Email on In alarm')).toBeVisible();

    // Act
    await user.click(within(table).getByRole('button', { name: `Actions for ${ALARM_NAME}` }));
    await user.click(await screen.findByRole('menuitem', { name: 'Test alarm: In alarm' }));

    // Assert
    expect(await screen.findByText(`Set the alarm ${ALARM_NAME} to In alarm.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', testApi)).toEqual([{ state: 'ALARM' }]);

    // Act
    await user.click(within(table).getByRole('button', { name: `Actions for ${ALARM_NAME}` }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete alarm' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );

    // Assert
    expect(await screen.findByText(`Deleted the alarm ${ALARM_NAME}.`)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', deleteApi)).toHaveLength(1);
  });

  it('should not offer alarms on Instance metadata service no token', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(tabRoutes());
    renderApp(PAGE);

    // Act
    await user.click(await screen.findByRole('button', { name: /Metric/ }));
    await user.click(
      await screen.findByRole('option', { name: 'Instance metadata service no token' }),
    );

    // Assert
    expect(
      await screen.findByText(/alarms cannot watch Instance metadata service no token/),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Add alarm' })).toBeDisabled();
  });
});
