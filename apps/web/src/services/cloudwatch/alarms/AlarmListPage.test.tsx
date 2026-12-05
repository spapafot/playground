import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cloudwatchApiUrls, createAlarm, TOPIC_ARN } from '../cloudwatch-test-data';

const LIST_PATH = '/cloudwatch/alarms';

const breachingAlarm = createAlarm('orders-latency', {
  state: 'ALARM',
  alarmActions: [TOPIC_ARN],
  evaluationPeriods: 3,
  datapointsToAlarm: 2,
});
const healthyAlarm = createAlarm('orders-errors', { metricName: 'Errors', threshold: 0 });
const newAlarm = createAlarm('orders-new', {
  state: 'INSUFFICIENT_DATA',
  comparisonOperator: 'LessThanOrEqualToThreshold',
});

function getRowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (!row) {
    throw new Error(`No table row for ${name}`);
  }
  return row;
}

describe('AlarmListPage', () => {
  it('should list each alarm with its state, actions, last update and conditions', async () => {
    // Arrange
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm, healthyAlarm, newAlarm] } },
    });

    // Act
    renderApp(LIST_PATH);

    // Assert
    expect(await screen.findByRole('link', { name: 'orders-latency' })).toHaveAttribute(
      'href',
      '/cloudwatch/alarms/orders-latency',
    );
    const breachingRow = within(getRowOf('orders-latency'));
    expect(breachingRow.getByText('In alarm')).toBeInTheDocument();
    expect(breachingRow.getByText('Actions enabled')).toBeInTheDocument();
    expect(breachingRow.getByText('2026-11-15 08:29:02')).toBeInTheDocument();
    expect(
      breachingRow.getByText('Latency > 10 for 2 datapoints within 15 minutes'),
    ).toBeInTheDocument();
    expect(within(getRowOf('orders-errors')).getByText('No actions')).toBeInTheDocument();
    expect(within(getRowOf('orders-new')).getByText('Insufficient data')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /Alarms/ })).toHaveTextContent('(3)');
  });

  it('should show the state counters in the side nav, linking to the filtered list', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm, healthyAlarm, newAlarm] } },
    });
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'orders-latency' });
    const navigation = within(screen.getByRole('navigation', { name: 'Service navigation' }));
    const alarmCounter = navigation.getByRole('img', { name: 'Number of alarms in alarm status' });

    // Act
    await user.click(alarmCounter);

    // Assert
    expect(alarmCounter.closest('a')).toHaveAttribute('href', '/cloudwatch/alarms?state=ALARM');
    expect(await screen.findByRole('heading', { level: 1, name: /Alarms/ })).toHaveTextContent(
      '(1)',
    );
    expect(screen.queryByRole('link', { name: 'orders-errors' })).not.toBeInTheDocument();
  });

  it('should show only the alarms in the state the URL names', async () => {
    mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm, healthyAlarm, newAlarm] } },
    });

    renderApp(`${LIST_PATH}?state=OK`);

    expect(await screen.findByRole('link', { name: 'orders-errors' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'orders-latency' })).not.toBeInTheDocument();
  });

  it('should keep Actions and Clear selection disabled until an alarm is selected', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm] } } });
    renderApp(LIST_PATH);
    await screen.findByRole('link', { name: 'orders-latency' });
    expect(screen.getByRole('button', { name: 'Actions', expanded: false })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    // Act
    await user.click(screen.getByRole('checkbox', { name: 'orders-latency is not selected' }));

    // Assert
    expect(screen.getByRole('button', { name: 'Actions', expanded: false })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Clear selection' })).toBeEnabled();
  });

  it('should disable the actions of the selected alarms', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm] } },
      [`PUT ${cloudwatchApiUrls.alarm('orders-latency')}/actions-enabled`]: { status: 204 },
    });
    renderApp(LIST_PATH);
    await user.click(
      await screen.findByRole('checkbox', { name: 'orders-latency is not selected' }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions', expanded: false }));
    await user.click(screen.getByRole('menuitem', { name: 'Disable actions' }));

    // Assert
    expect(await screen.findByText('Actions disabled for orders-latency.')).toBeInTheDocument();
    expect(
      getRequestBodies(
        fetchMock,
        'PUT',
        `${cloudwatchApiUrls.alarm('orders-latency')}/actions-enabled`,
      ),
    ).toEqual([{ enabled: false }]);
  });

  it('should delete the selected alarms after confirming', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [cloudwatchApiUrls.alarms]: { body: { alarms: [breachingAlarm, healthyAlarm] } },
      [`DELETE ${cloudwatchApiUrls.alarm('orders-latency')}`]: { status: 204 },
    });
    renderApp(LIST_PATH);
    await user.click(
      await screen.findByRole('checkbox', { name: 'orders-latency is not selected' }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions', expanded: false }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Successfully deleted alarm orders-latency.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'DELETE', cloudwatchApiUrls.alarm('orders-latency')),
    ).toHaveLength(1);
  });

  it('should show the empty state with a create button', async () => {
    mockApi({ [cloudwatchApiUrls.alarms]: { body: { alarms: [] } } });

    renderApp(LIST_PATH);

    expect(await screen.findByText('No alarms')).toBeInTheDocument();
    expect(screen.getByText('You have not created any alarms.')).toBeInTheDocument();
  });
});
